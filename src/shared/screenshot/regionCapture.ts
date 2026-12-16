// 专用框选窗口的最小协议，不暴露主应用 API。
export const REGION_CAPTURE_CHANNELS = {
  snapshot: 'region-capture:snapshot',
  select: 'region-capture:select',
  cancel: 'region-capture:cancel',
} as const;
export interface RegionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface RegionCaptureSnapshot {
  copy: { instruction: string; cancel: string; error: string };
}
export interface RegionCaptureApi {
  snapshot: () => Promise<RegionCaptureSnapshot>;
  select: (rect: RegionRect) => Promise<void>;
  cancel: () => Promise<void>;
}
