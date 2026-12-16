/** 面板坐标，原点位于窗口左上角。 */
export type PanelPosition = { x: number; y: number };
/** 拖动边界计算使用的宽高。 */
export type PanelSize = { width: number; height: number };

/** 将面板约束在可见窗口内；窗口小于面板时保留左上入口。 */
export function clampPanelPosition(
  /** 用户拖动后的目标坐标。 */ position: PanelPosition,
  /** 当前展开或收起状态的面板尺寸。 */ panel: PanelSize,
  /** 当前预览窗口的尺寸。 */ viewport: PanelSize
): PanelPosition {
  return {
    x: Math.max(0, Math.min(position.x, Math.max(0, viewport.width - panel.width))),
    y: Math.max(0, Math.min(position.y, Math.max(0, viewport.height - panel.height))),
  };
}
