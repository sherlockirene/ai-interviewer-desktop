import type { Rectangle } from 'electron';

/** 中文：为 Windows 无边框窗口计算圆角裁切区域；最大化时保持矩形。 */
export function resolveWindowShape(
  width: number,
  height: number,
  isMaximized: boolean,
  requestedRadius = 12
): Rectangle[] {
  if (width <= 0 || height <= 0) return [];
  if (isMaximized) return [{ x: 0, y: 0, width, height }];

  const radius = Math.max(
    0,
    Math.min(
      Math.floor(requestedRadius),
      Math.floor(width / 2),
      Math.floor(height / 2)
    )
  );
  if (radius === 0) return [{ x: 0, y: 0, width, height }];

  const rows: Rectangle[] = [];
  let rowStart = 0;
  let previousInset = -1;

  for (let y = 0; y < height; y += 1) {
    const distanceFromCorner = Math.min(y, height - 1 - y);
    const verticalOffset = radius - distanceFromCorner;
    const inset =
      distanceFromCorner < radius
        ? Math.ceil(
            radius - Math.sqrt(radius ** 2 - Math.max(0, verticalOffset) ** 2)
          )
        : 0;

    if (previousInset !== -1 && inset !== previousInset) {
      rows.push({
        x: previousInset,
        y: rowStart,
        width: width - previousInset * 2,
        height: y - rowStart,
      });
      rowStart = y;
    }
    previousInset = inset;
  }

  rows.push({
    x: previousInset,
    y: rowStart,
    width: width - previousInset * 2,
    height: height - rowStart,
  });

  return rows.filter(row => row.width > 0 && row.height > 0);
}
