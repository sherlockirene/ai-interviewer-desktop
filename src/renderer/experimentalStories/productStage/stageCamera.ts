// 中文：目标只用于定位导览，镜头始终保留完整应用视野。
export interface StageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface StageCamera {
  scale: number;
  x: number;
  y: number;
}
export function fitStageCamera(
  _viewport: { width: number; height: number },
  _target: StageRect
): StageCamera {
  return { scale: 1, x: 0, y: 0 };
}
