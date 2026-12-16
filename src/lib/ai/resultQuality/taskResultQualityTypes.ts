// AI 任务结果质量契约使用的公共类型。

/** 语义清洗确定丢弃字段的稳定原因。 */
export type RejectedContentReason =
  | 'nullish'
  | 'empty_string'
  /** 字段类型不符合当前任务可展示契约。 */
  | 'invalid_type'
  | 'non_finite_number'
  | 'empty_array'
  | 'empty_object'
  | 'truncated'
  | 'placeholder';

/** 被语义清洗器丢弃的字段诊断。 */
export type RejectedContentPath = {
  /** 字段在原始业务结果中的稳定路径。 */
  path: string;
  /** 字段被丢弃的稳定原因。 */
  reason: RejectedContentReason;
};

/** 语义清洗器的任务专用参数。 */
export type MeaningfulContentOptions = {
  /** 判断字符串是否是当前任务明确占位文案的回调。 */
  isPlaceholder?: (value: string, path: string) => boolean;
};

/** 递归清洗后返回的有效内容与字段级诊断。 */
export type MeaningfulContentResult<TValue = unknown> = {
  /** 清洗后的有效值；整棵内容为空时省略。 */
  value?: TValue;
  /** 最终保留的叶子字段路径。 */
  acceptedPaths: string[];
  /** 清洗过程中丢弃的字段路径与原因。 */
  rejectedPaths: RejectedContentPath[];
};

/** 一个稳定业务要求，可由多个兼容字段路径中的任意一个满足。 */
export type TaskQualityRequirement = {
  /** 业务要求的稳定标识。 */
  id: string;
  /** 可满足要求的字段路径；数组使用 `[]` 表示任意元素。 */
  paths: string[];
  /** 要求在当前分组内的相对权重，默认值为 1。 */
  weight?: number;
};

/** 参与核心完整度计算的稳定业务分组。 */
export type TaskQualityGroupPolicy = {
  /** 分组稳定标识。 */
  id: string;
  /** 面向用户的分组名称。 */
  label: string;
  /** 分组在核心完整度中的权重。 */
  weight: number;
  /** 当前分组包含的稳定业务要求。 */
  requirements: TaskQualityRequirement[];
};

/** 一个 AI 任务版本化的质量契约。 */
export type TaskResultQualityPolicy = {
  /** 契约版本；旧结果不得使用新版本追溯评分。 */
  version: string;
  /** 参与核心完整度计算的业务分组。 */
  groups: TaskQualityGroupPolicy[];
};

/** 单个质量分组的计算结果。 */
export type TaskQualityGroupResult = {
  /** 分组稳定标识。 */
  id: string;
  /** 面向用户的分组名称。 */
  label: string;
  /** 分组要求覆盖百分比。 */
  percentage: number;
  /** 已满足的业务要求标识。 */
  satisfiedRequirementIds: string[];
  /** 尚未满足的业务要求标识。 */
  missingRequirementIds: string[];
};

/** AI 任务最终内容质量；partial 仍属于成功结果。 */
export type TaskResultQuality = {
  /** 本次评分使用的质量契约版本。 */
  contractVersion: string;
  /** 有效内容状态。 */
  state: 'empty' | 'partial' | 'complete';
  /** 核心业务要求的结构覆盖百分比。 */
  corePercentage: number;
  /** 各稳定业务分组的覆盖结果。 */
  groups: TaskQualityGroupResult[];
  /** 清洗后存在的有效叶子字段路径。 */
  acceptedPaths: string[];
  /** 有效但未进入核心完整度分母的扩展字段路径。 */
  extensionPaths: string[];
};

/** 质量评估器的完整参数。 */
export type EvaluateTaskResultQualityInput = {
  /** 已完成任务适配和语义清洗的领域字段。 */
  data: Record<string, unknown>;
  /** 不参与核心计分、但可以构成可见成功的附加内容。 */
  additionalDisplayContent?: unknown[];
  /** 当前请求绑定的版本化质量契约。 */
  policy: TaskResultQualityPolicy;
};
