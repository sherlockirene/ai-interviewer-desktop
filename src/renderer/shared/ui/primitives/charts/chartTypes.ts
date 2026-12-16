// 复盘图表 Primitive 共享的通用数据契约。

/** 图表和可访问性替代文本共享的标签数值项。 */
export interface ChartValueItem {
  /** 跨渲染保持稳定的通用标识。 */
  id: string;
  /** 向用户展示的本地化标签。 */
  label: string;
  /** 有限数值；业务层负责提供已经归一化的数据。 */
  value: number;
  /** 可选的语义着色分数；构成值与评分值不同时使用。 */
  toneValue?: number;
  /** 当前贡献值对应的维度权重上限。 */
  maxValue?: number;
  /** 分类图表使用的稳定语义色；不得依赖过滤后的数组位置。 */
  color?: string;
}

/** 雷达轴数据项；允许维度存在但分值缺失。 */
export interface RadarScoreItem {
  /** 跨渲染保持稳定的雷达维度标识。 */
  id: string;
  /** 向用户展示的本地化维度名称。 */
  label: string;
  /** 有限分值；模型未返回该维度时为空，禁止补零。 */
  value?: number;
  /** 雷达轴上限，必须大于零。 */
  max: number;
  /** 分值后的紧凑统计补充，例如波动值或前后差值。 */
  suffix?: string;
}

/** 雷达图同一轴上的稳健分布范围。 */
export interface RadarScoreRangeItem {
  /** 对应 RadarScoreItem 的稳定维度标识。 */
  id: string;
  /** 第 25 百分位或其他业务侧确定的下界。 */
  lower: number;
  /** 第 75 百分位或其他业务侧确定的上界。 */
  upper: number;
}

/** 有序数值档位。 */
export interface ScoreBandItem {
  /** 档位的稳定标识。 */
  id: string;
  /** 向用户展示的档位名称。 */
  label: string;
  /** 档位包含的最小值。 */
  min: number;
  /** 档位包含的最大值。 */
  max: number;
}

/** 双变量散点及其业务侧预计算结果。 */
export interface LeverageChartItem {
  /** 跨图表选择使用的稳定标识。 */
  id: string;
  /** 向用户展示的本地化标签。 */
  label: string;
  /** 0–100 的维度权重百分数。 */
  weight: number;
  /** 0–100 的当前分数缺口。 */
  scoreGap: number;
  /** 业务侧预计算的改进机会值。 */
  opportunity: number;
  /** 0–100 的原始维度分，用于稳定语义着色。 */
  score?: number;
}

/** 热力图行或列的通用坐标标签。 */
export interface HeatmapAxisItem {
  /** 用于关联单元格的稳定标识。 */
  id: string;
  /** 向用户展示的本地化标签。 */
  label: string;
}

/** 热力图的一个交叉数值。 */
export interface HeatmapCell {
  /** 对应 rows 中的稳定标识。 */
  rowId: string;
  /** 对应 columns 中的稳定标识。 */
  columnId: string;
  /** 0–100 的展示数值。 */
  value: number;
}

/** 图表不可用时可读取的数值或分类 fallback 行。 */
export interface ChartFallbackItem {
  /** 向用户展示的标签或行列组合标签。 */
  label: string;
  /** 向用户展示的有限数值或分类文本。 */
  value: number | string;
}
