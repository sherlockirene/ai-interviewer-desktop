// FSRS 单图流程使用的基础节点、决策节点和正交连线。
import type { ReactNode } from 'react';

export const FLOW_NODE_FILL = 'var(--ui-chart-wash)';
export const FLOW_NODE_STROKE = 'var(--ui-border)';
export const FLOW_EDGE_COLOR = 'var(--ui-text-subtle)';

/** 流程节点的稳定几何信息。 */
export interface FlowNodeGeometry {
  /** 节点左上角横坐标。 */
  x: number;
  /** 节点左上角纵坐标。 */
  y: number;
  /** 节点宽度。 */
  width: number;
  /** 节点高度。 */
  height: number;
}

/** 标准矩形节点参数。 */
export interface FlowNodeProps extends FlowNodeGeometry {
  /** 节点主标题。 */
  title: string;
  /** 节点辅助说明。 */
  detail: string;
  /** 可选强调色。 */
  color?: string;
  /** 用于测试和语义定位的属性。 */
  dataAttribute?: string;
}

/** 绘制紧凑的两行流程节点。 */
export const FlowNode = ({
  x,
  y,
  width,
  height,
  title,
  detail,
  color = 'var(--ui-text-primary)',
  dataAttribute,
}: FlowNodeProps) => {
  const centerX = x + width / 2;
  return (
    <g {...(dataAttribute ? { [dataAttribute]: true } : {})}>
      <rect
        fill={FLOW_NODE_FILL}
        height={height}
        rx={8}
        stroke={color}
        strokeOpacity={1 / 3}
        width={width}
        x={x}
        y={y}
      />
      <text
        fill={color}
        fontSize={14}
        fontWeight={650}
        textAnchor="middle"
        x={centerX}
        y={y + height / 2 - 3}
      >
        {title}
      </text>
      <text
        fill="var(--ui-text-secondary)"
        fontSize={11}
        textAnchor="middle"
        x={centerX}
        y={y + height / 2 + 16}
      >
        {detail}
      </text>
    </g>
  );
};

/** 决策菱形参数。 */
export interface DecisionNodeProps {
  /** 菱形中心横坐标。 */
  centerX: number;
  /** 菱形中心纵坐标。 */
  centerY: number;
  /** 横向半径。 */
  halfWidth: number;
  /** 纵向半径。 */
  halfHeight: number;
  /** 决策标题。 */
  title: string;
  /** 决策问题。 */
  detail: string;
  /** 决策强调色。 */
  color?: string;
}

/** 绘制带两行说明的决策菱形。 */
export const DecisionNode = ({
  centerX,
  centerY,
  halfWidth,
  halfHeight,
  title,
  detail,
  color = 'var(--ui-text-primary)',
}: DecisionNodeProps) => (
  <g>
    <polygon
      fill={color}
      fillOpacity={16 / 255}
      points={`${centerX - halfWidth},${centerY} ${centerX},${centerY - halfHeight} ${centerX + halfWidth},${centerY} ${centerX},${centerY + halfHeight}`}
      stroke={color}
      strokeOpacity={112 / 255}
      strokeWidth={1.5}
    />
    <text
      fill={color}
      fontSize={13}
      fontWeight={700}
      textAnchor="middle"
      x={centerX}
      y={centerY - 4}
    >
      {title}
    </text>
    <text
      fill="var(--ui-text-secondary)"
      fontSize={10.5}
      textAnchor="middle"
      x={centerX}
      y={centerY + 15}
    >
      {detail}
    </text>
  </g>
);

/** 正交线依次经过的坐标点。 */
export type FlowPoint = readonly [number, number];

/** 将轴对齐折点转换为带小圆角的 SVG 路径。 */
export const buildOrthogonalPath = (
  /** 路径依次经过的折点。 */ points: readonly FlowPoint[],
  /** 拐角圆角半径。 */ radius = 7
): string => {
  if (points.length < 2) return '';
  const segmentLength = (/** 线段起点下标。 */ index: number) => {
    const [startX, startY] = points[index];
    const [endX, endY] = points[index + 1];
    return Math.hypot(endX - startX, endY - startY);
  };
  let path = `M${points[0][0]},${points[0][1]}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const [previousX, previousY] = points[index - 1];
    const [currentX, currentY] = points[index];
    const [nextX, nextY] = points[index + 1];
    const cornerRadius = Math.min(
      radius,
      segmentLength(index - 1) / 2,
      segmentLength(index) / 2
    );
    const incomingX = currentX - Math.sign(currentX - previousX) * cornerRadius;
    const incomingY = currentY - Math.sign(currentY - previousY) * cornerRadius;
    const outgoingX = currentX + Math.sign(nextX - currentX) * cornerRadius;
    const outgoingY = currentY + Math.sign(nextY - currentY) * cornerRadius;
    path += ` L${incomingX},${incomingY} Q${currentX},${currentY} ${outgoingX},${outgoingY}`;
  }
  const [lastX, lastY] = points[points.length - 1];
  return `${path} L${lastX},${lastY}`;
};

/** 流程连线参数。 */
export interface FlowEdgeProps {
  /** 正交折点。 */
  points: readonly FlowPoint[];
  /** 线条颜色。 */
  color?: string;
  /** 是否使用虚线。 */
  dashed?: boolean;
  /** 是否绘制终点箭头。 */
  arrow?: boolean;
  /** 附加 CSS 类名。 */
  className?: string;
  /** 附加语义属性。 */
  dataAttribute?: string;
  /** 透明度。 */
  opacity?: number;
}

/** 绘制流程中的公共正交连线。 */
export const FlowEdge = ({
  points,
  color = FLOW_EDGE_COLOR,
  dashed = false,
  arrow = true,
  className = '',
  dataAttribute,
  opacity = 1,
}: FlowEdgeProps) => (
  <path
    {...(dataAttribute ? { [dataAttribute]: true } : {})}
    className={`fsrs-flow-edge ${className}`.trim()}
    d={buildOrthogonalPath(points)}
    fill="none"
    markerEnd={arrow ? 'url(#fsrs-arrow)' : undefined}
    stroke={color}
    strokeDasharray={dashed ? '7 6' : undefined}
    strokeOpacity={opacity}
    strokeWidth={1.7}
  />
);

/** SVG 流程分区标题参数。 */
export interface FlowSectionLabelProps {
  /** 标题横坐标。 */
  x: number;
  /** 标题纵坐标。 */
  y: number;
  /** 标题内容。 */
  children: ReactNode;
}

/** 绘制不侵占节点空间的流程分区标题。 */
export const FlowSectionLabel = ({ x, y, children }: FlowSectionLabelProps) => (
  <text
    fill="var(--ui-text-subtle)"
    fontSize={10.5}
    fontWeight={600}
    x={x}
    y={y}
  >
    {children}
  </text>
);
