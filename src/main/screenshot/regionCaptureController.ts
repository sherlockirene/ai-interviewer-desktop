// 框选生命周期与 IPC 授权：图像仅驻留内存，取消不产生截图。
import { REGION_CAPTURE_CHANNELS } from 'shared/screenshot/regionCapture';
import type {
  RegionCaptureSnapshot,
  RegionRect,
} from 'shared/screenshot/regionCapture';

interface RegionWindow {
  id: number;
  mainFrame: unknown;
  load(): Promise<void>;
  show(): void;
  hide(): void;
  focus(): void;
  close(): void;
  onClosed(callback: () => void): unknown;
}
interface CaptureResult {
  buffer: Uint8Array;
  width: number;
  height: number;
  format: 'image/png';
  source: 'region';
}
export interface RegionCaptureTarget extends RegionCaptureSnapshot {
  width: number;
  height: number;
  preferred?: boolean;
  createWindow(): RegionWindow;
  /** 中文：框选完成、覆盖层隐藏后采集；入参使用屏幕 DIP 坐标。 */
  crop(rect: RegionRect): CaptureResult | Promise<CaptureResult>;
}
interface RegionEvent {
  sender: { id: number };
  senderFrame: unknown;
}

/** 使用当前屏幕实际图像像素比例，处理混合 DPI 和边缘拖动。 */
export const selectionToImageRect = (
  rect: RegionRect | undefined,
  target: {
    width: number;
    height: number;
    imageWidth: number;
    imageHeight: number;
  }
): RegionRect => {
  if (
    !rect ||
    ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
    rect.width < 2 ||
    rect.height < 2
  )
    throw new Error('capture_invalid_region');
  const left = Math.max(0, Math.min(target.width, rect.x));
  const top = Math.max(0, Math.min(target.height, rect.y));
  const right = Math.max(left, Math.min(target.width, rect.x + rect.width));
  const bottom = Math.max(top, Math.min(target.height, rect.y + rect.height));
  if (right - left < 2 || bottom - top < 2)
    throw new Error('capture_invalid_region');
  const x = Math.floor((left * target.imageWidth) / target.width);
  const y = Math.floor((top * target.imageHeight) / target.height);
  return {
    x,
    y,
    width: Math.ceil((right * target.imageWidth) / target.width) - x,
    height: Math.ceil((bottom * target.imageHeight) / target.height) - y,
  };
};

/** 为每屏窗口授权，只接受所属主框架；任意终态关闭所有覆盖窗口。 */
export const createRegionCaptureController = (deps: {
  handle: (
    channel: string,
    handler: (event: RegionEvent, rect?: RegionRect) => unknown
  ) => unknown;
  getTargets: () => Promise<RegionCaptureTarget[]>;
}) => {
  let busy = false;
  let selectionPending = false;
  let settle:
    | {
        resolve: (result: CaptureResult) => void;
        reject: (error: Error) => void;
      }
    | undefined;
  const owners = new Map<
    number,
    { window: RegionWindow; target: RegionCaptureTarget }
  >();
  const owned = (event: RegionEvent) => {
    const owner = owners.get(event.sender.id);
    if (!owner || !settle || event.senderFrame !== owner.window.mainFrame)
      throw new Error('capture_sender_invalid');
    return owner;
  };
  deps.handle(REGION_CAPTURE_CHANNELS.snapshot, event => {
    const { target } = owned(event);
    return { copy: target.copy };
  });
  deps.handle(REGION_CAPTURE_CHANNELS.select, (event, rect) => {
    const { target } = owned(event);
    const selected = selectionToImageRect(rect, {
      width: target.width,
      height: target.height,
      imageWidth: target.width,
      imageHeight: target.height,
    });
    if (selectionPending) throw new Error('capture_busy');
    selectionPending = true;
    const pending = settle;
    for (const { window } of owners.values()) window.hide();
    return Promise.resolve()
      .then(() => target.crop(selected))
      .then(
        result => pending?.resolve(result),
        error =>
          pending?.reject(
            error instanceof Error ? error : new Error('capture_failed')
          )
      );
  });
  deps.handle(REGION_CAPTURE_CHANNELS.cancel, event => {
    owned(event);
    settle?.reject(new Error('capture_cancelled'));
  });
  return async (): Promise<CaptureResult> => {
    if (busy) throw new Error('capture_busy');
    busy = true;
    try {
      const targets = await deps.getTargets();
      if (!targets.length) throw new Error('capture_display_unavailable');
      const result = new Promise<CaptureResult>((resolve, reject) => {
        settle = { resolve, reject };
      });
      // 即使窗口加载失败，也有消费者处理已创建的结果 Promise。
      void result.catch(() => undefined);
      for (const target of targets) {
        const window = target.createWindow();
        owners.set(window.id, { window, target });
        window.onClosed(() => settle?.reject(new Error('capture_cancelled')));
      }
      await Promise.race([
        Promise.all([...owners.values()].map(({ window }) => window.load())),
        result,
      ]);
      for (const { window } of owners.values()) window.show();
      const preferred =
        [...owners.values()].find(owner => owner.target.preferred) ??
        owners.values().next().value;
      preferred?.window.focus();
      return await result;
    } finally {
      settle = undefined;
      for (const { window } of owners.values()) window.close();
      owners.clear();
      selectionPending = false;
      busy = false;
    }
  };
};
