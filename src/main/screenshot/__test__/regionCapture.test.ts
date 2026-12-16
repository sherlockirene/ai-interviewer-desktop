// 框选须按实际图像比例裁剪，取消不得产出整屏；仅所属窗口可提交。
import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

const load = async () => {
  const module = await import('../regionCaptureController').catch(() => null);
  expect(module?.createRegionCaptureController).toBeTypeOf('function');
  return module!;
};
const setup = async () => {
  const module = await load();
  const handlers = new Map<string, Function>();
  const windows: Array<{
    id: number;
    mainFrame: object;
    close: ReturnType<typeof vi.fn>;
    emitter: EventEmitter;
  }> = [];
  const crop = vi.fn((rect: { width: number; height: number }) => ({
    buffer: new Uint8Array([1, 2]),
    width: rect.width,
    height: rect.height,
    format: 'image/png' as const,
    source: 'region' as const,
  }));
  const capture = module.createRegionCaptureController({
    handle: (channel: string, fn: Function) => handlers.set(channel, fn),
    getTargets: async () => [
      {
        width: 1280,
        height: 720,
        copy: { instruction: 'Select', cancel: 'Cancel', error: 'Retry' },
        crop,
        createWindow: () => {
          const emitter = new EventEmitter();
          const w = {
            id: 77,
            mainFrame: {},
            load: async () => {},
            show: vi.fn(),
            hide: vi.fn(),
            focus: vi.fn(),
            close: vi.fn(() => emitter.emit('closed')),
            onClosed: (fn: () => void) => emitter.on('closed', fn),
            emitter,
          };
          windows.push(w);
          return w;
        },
      },
    ],
  });
  const event = () => ({
    sender: { id: windows[0].id },
    senderFrame: windows[0].mainFrame,
  });
  return { capture, handlers, windows, crop, event };
};

describe('Windows region capture', () => {
  it('cancels while an overlay is still loading instead of waiting indefinitely', async () => {
    const module = await load();
    const handlers = new Map<string, Function>();
    const frame = {};
    const close = vi.fn();
    const show = vi.fn();
    const capture = module.createRegionCaptureController({
      handle: (channel, handler) => handlers.set(channel, handler),
      getTargets: async () => [
        {
          width: 100,
          height: 100,
          imageWidth: 100,
          imageHeight: 100,
          imageDataUrl: '',
          copy: { instruction: '', cancel: '', error: '' },
          crop: vi.fn(),
          createWindow: () => ({
            id: 2,
            mainFrame: frame,
            load: () => new Promise(() => {}),
            show,
            hide: vi.fn(),
            focus: vi.fn(),
            close,
            onClosed: vi.fn(),
          }),
        },
      ],
    });
    const result = capture();
    const rejected = expect(result).rejects.toThrow('capture_cancelled');
    await Promise.resolve();
    handlers.get('region-capture:cancel')!({
      sender: { id: 2 },
      senderFrame: frame,
    });
    await rejected;
    expect(close).toHaveBeenCalledOnce();
    expect(show).not.toHaveBeenCalled();
  }, 300);
  it('passes selected display coordinates to capture and closes the overlays', async () => {
    const s = await setup();
    const result = s.capture();
    await vi.waitFor(() => expect(s.windows).toHaveLength(1));
    const snapshot = await s.handlers.get('region-capture:snapshot')!(
      s.event()
    );
    expect(snapshot).toMatchObject({ copy: { instruction: 'Select' } });
    await s.handlers.get('region-capture:select')!(s.event(), {
      x: 10,
      y: 20,
      width: 100,
      height: 50,
    });
    await expect(result).resolves.toMatchObject({
      width: 100,
      height: 50,
      source: 'region',
    });
    expect(s.crop).toHaveBeenCalledWith({
      x: 10,
      y: 20,
      width: 100,
      height: 50,
    });
    expect(s.windows[0].close).toHaveBeenCalled();
  });
  it('rejects foreign frames, cancels without cropping, and permits the next capture', async () => {
    const s = await setup();
    const result = s.capture();
    const rejected = expect(result).rejects.toThrow('capture_cancelled');
    await vi.waitFor(() => expect(s.windows).toHaveLength(1));
    expect(() =>
      s.handlers.get('region-capture:select')!(
        { sender: { id: 77 }, senderFrame: {} },
        { x: 1, y: 1, width: 50, height: 50 }
      )
    ).toThrow('capture_sender_invalid');
    expect(() =>
      s.handlers.get('region-capture:snapshot')!({
        sender: { id: 999 },
        senderFrame: {},
      })
    ).toThrow('capture_sender_invalid');
    s.handlers.get('region-capture:cancel')!(s.event());
    await rejected;
    expect(s.crop).not.toHaveBeenCalled();
    const next = s.capture();
    const nextRejected = expect(next).rejects.toThrow('capture_cancelled');
    await vi.waitFor(() => expect(s.windows).toHaveLength(2));
    s.windows[1].emitter.emit('closed');
    await nextRejected;
  });
  it('rejects overlapping capture requests and invalid selection values', async () => {
    const s = await setup();
    const first = s.capture();
    const rejected = expect(first).rejects.toThrow('capture_cancelled');
    await vi.waitFor(() => expect(s.windows).toHaveLength(1));
    await expect(s.capture()).rejects.toThrow('capture_busy');
    expect(() =>
      s.handlers.get('region-capture:select')!(s.event(), {
        x: NaN,
        y: 0,
        width: 100,
        height: 20,
      })
    ).toThrow('capture_invalid_region');
    s.handlers.get('region-capture:cancel')!(s.event());
    await rejected;
  });
  it('uses image dimensions rather than assuming one display scale', async () => {
    const module = await load();
    expect(
      module.selectionToImageRect(
        { x: 50, y: 40, width: 200, height: 100 },
        { width: 1000, height: 800, imageWidth: 1500, imageHeight: 1200 }
      )
    ).toEqual({ x: 75, y: 60, width: 300, height: 150 });
    expect(
      module.selectionToImageRect(
        { x: 990, y: 790, width: 30, height: 30 },
        { width: 1000, height: 800, imageWidth: 1500, imageHeight: 1200 }
      )
    ).toEqual({ x: 1485, y: 1185, width: 15, height: 15 });
  });
});
