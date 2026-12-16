// Shared display model for renderer-side structured content presentation.

export type DisplayTheme = 'emerald' | 'blue' | 'neutral';

export type DisplayTextVariant = 'body' | 'subtitle';

export type DisplayColorScheme =
  | 'default'
  | 'skill'
  | 'requirement'
  | 'tag'
  | 'status';

export interface DisplayColumn {
  key: string;
  header: string;
}

export interface DisplayTimelineFormat {
  title: string;
  subtitle?: string;
  period?: string;
  description?: string;
}

export interface DisplayTextField {
  key: string;
  label: string;
  kind: 'text';
  value: string;
  textVariant: DisplayTextVariant;
}

export interface DisplayChipField {
  key: string;
  label: string;
  kind: 'chips';
  value: string[];
  colorScheme: DisplayColorScheme;
}

export interface DisplayListField {
  key: string;
  label: string;
  kind: 'list' | 'collapsible';
  value: string[];
  collapsibleThreshold: number;
}

export interface DisplayTableField {
  key: string;
  label: string;
  kind: 'table';
  value: Record<string, unknown>[];
  columns: DisplayColumn[];
}

export interface DisplayTimelineField {
  key: string;
  label: string;
  kind: 'timeline';
  value: Record<string, unknown>[];
  format: DisplayTimelineFormat;
}

/** 紧凑指标组中的一个通用指标。 */
export interface DisplayMetricItem {
  /** 供局部渲染稳定复用的键。 */
  key: string;
  /** 向用户展示的本地化指标名称。 */
  label: string;
  /** 已格式化的简短指标值。 */
  value: string;
  /** 可选的解释或趋势文字。 */
  description?: string;
}

/** 并排展示的一组紧凑数值。 */
export interface DisplayMetricGroupField {
  key: string;
  label: string;
  kind: 'metricGroup';
  value: DisplayMetricItem[];
}

/** 雷达图中一条通用数值轴。 */
export interface DisplayRadarItem {
  id: string;
  label: string;
  /** 已归一化的有限数值。 */
  value: number;
  /** 大于零的雷达轴上限。 */
  max: number;
}

/** 使用共享雷达 Primitive 的通用字段。 */
export interface DisplayRadarField {
  key: string;
  label: string;
  kind: 'radar';
  /** 图表的可访问说明。 */
  ariaLabel: string;
  value: DisplayRadarItem[];
  /** 固定高度，避免图表加载改变页面布局。 */
  height?: number;
}

/** 通用条形图或信号分布中的一个标签数值。 */
export interface DisplayChartValueItem {
  id: string;
  label: string;
  value: number;
}

/** 使用共享条形图 Primitive 的通用字段。 */
export interface DisplayBarField {
  key: string;
  label: string;
  kind: 'bar';
  ariaLabel: string;
  value: DisplayChartValueItem[];
  height?: number;
}

/** 通用有序数值档位。 */
export interface DisplayBandItem {
  id: string;
  label: string;
  /** 档位包含的最小值。 */
  min: number;
  /** 档位包含的最大值。 */
  max: number;
}

/** 当前值在有序阈值区间中的位置。 */
export interface DisplayBandField {
  key: string;
  label: string;
  kind: 'band';
  ariaLabel: string;
  /** 当前有限数值。 */
  value: number;
  /** 按数值升序排列的互斥档位。 */
  bands: DisplayBandItem[];
  height?: number;
}

/** 多个分段对整体构成的通用字段。 */
export interface DisplayStackedBarField {
  key: string;
  label: string;
  kind: 'stackedBar';
  ariaLabel: string;
  value: DisplayChartValueItem[];
  height?: number;
}

/** 通用双变量散点。 */
export interface DisplayScatterItem {
  id: string;
  label: string;
  /** 纵轴使用的权重百分数。 */
  weight: number;
  /** 横轴使用的分数缺口。 */
  scoreGap: number;
  /** 向用户展示的预计算结果。 */
  opportunity: number;
}

/** 表达两个数值变量关系的通用字段。 */
export interface DisplayScatterField {
  key: string;
  label: string;
  kind: 'scatter';
  ariaLabel: string;
  value: DisplayScatterItem[];
  height?: number;
}

/** 热力图的通用行或列标签。 */
export interface DisplayHeatmapAxisItem {
  id: string;
  label: string;
}

/** 热力图的一个交叉数值。 */
export interface DisplayHeatmapCell {
  rowId: string;
  columnId: string;
  /** 0–100 的有限展示值。 */
  value: number;
}

/** 使用共享热力图 Primitive 的通用字段。 */
export interface DisplayHeatmapField {
  key: string;
  label: string;
  kind: 'heatmap';
  ariaLabel: string;
  rows: DisplayHeatmapAxisItem[];
  columns: DisplayHeatmapAxisItem[];
  value: DisplayHeatmapCell[];
  height?: number;
}

/** 使用共享堆叠分布图 Primitive 的通用字段。 */
export interface DisplayDistributionField {
  key: string;
  label: string;
  kind: 'distribution';
  ariaLabel: string;
  value: DisplayChartValueItem[];
  height?: number;
}

/** 真实覆盖进度或完成度的通用字段。 */
export interface DisplayProgressField {
  key: string;
  label: string;
  kind: 'progress';
  ariaLabel: string;
  /** 当前有效数量或已完成值，范围为 0 到 max。 */
  value: number;
  /** 大于零的分母或总量。 */
  max: number;
}

/** 说明结论、风险或下一步的紧凑提示字段。 */
export interface DisplayCalloutField {
  key: string;
  label: string;
  kind: 'callout';
  /** 仅表达展示语气，不包含业务状态机语义。 */
  tone: 'info' | 'warning' | 'danger' | 'success';
  value: string;
}

export type DisplayField =
  | DisplayTextField
  | DisplayChipField
  | DisplayListField
  | DisplayTableField
  | DisplayTimelineField
  | DisplayMetricGroupField
  | DisplayRadarField
  | DisplayBarField
  | DisplayBandField
  | DisplayStackedBarField
  | DisplayScatterField
  | DisplayHeatmapField
  | DisplayDistributionField
  | DisplayProgressField
  | DisplayCalloutField;

export interface DisplaySection {
  key: string;
  title: string;
  fields: DisplayField[];
}

/** 详情页签的通用展示配置。 */
export interface DisplayDetailTab {
  /** 用于本地页签状态的稳定键。 */
  key: string;
  /** 向用户展示的本地化页签标题。 */
  label: string;
  /** 当前页签展示的 section 键。 */
  sectionKeys: string[];
}

/** DisplayModel 的紧凑自适应布局提示。 */
export interface DisplayLayout {
  /** 始终优先展示的摘要 section 键。 */
  summarySectionKeys?: string[];
  /** 可在宽窗口并排展示的字段键。 */
  primaryFieldKeys?: string[];
  /** 仅在用户切换后展示的详情页签。 */
  detailTabs?: DisplayDetailTab[];
  /** 图表最大高度，防止长页面被图表撑开。 */
  maxChartHeight?: number;
  /** 窄窗口降级策略；当前仅允许稳定纵向堆叠。 */
  narrowLayout?: 'stack';
}

export interface DisplayModel {
  theme: DisplayTheme;
  sections: DisplaySection[];
  /** 可选的通用布局提示，不携带任何复盘领域结构。 */
  layout?: DisplayLayout;
}
