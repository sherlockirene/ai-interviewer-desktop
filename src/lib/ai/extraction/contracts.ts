import type {
  ExtractedJobInfo,
  ExtractedResumeInfo,
} from '../../../shared/interview-context/types';
import type {
  RejectedContentPath,
  TaskResultQuality,
} from '../resultQuality/taskResultQuality';

/** 上下文解释器提供给 Debug 的字段级质量诊断。 */
export type ExtractionQualityDiagnostics = {
  /** 最终保留的有效叶子字段路径。 */
  acceptedPaths: string[];
  /** 被语义清洗器丢弃的字段路径与稳定原因。 */
  rejectedPaths: RejectedContentPath[];
  /** 有效但未进入核心完整度分母的扩展字段路径。 */
  extensionPaths: string[];
};

/** 简历上下文任务解释后的领域结果。 */
export type ResumeExtractionResult = {
  /** 从简历动态提取的字段。 */
  extractedInfo: ExtractedResumeInfo;
  /** 自动生成的面试标题。 */
  generatedTitle: string;
  /** 界面展示的一句话摘要。 */
  compactSummary: string;
  /** 注入系统 Prompt 的格式化上下文。 */
  contextPrompt: string;
  /** 当前请求版本化的内容质量；旧兼容结果可以缺失。 */
  quality?: TaskResultQuality;
  /** 仅供 Debug 和诊断消费的字段级信息。 */
  qualityDiagnostics?: ExtractionQualityDiagnostics;
  /** Provider 返回的推理过程，仅在内存中使用。 */
  reasoning?: string;
  /** 实际执行请求的 Provider。 */
  provider?: { id: string; displayName: string };
  /** 实际执行请求的模型。 */
  model?: string;
};

/** 岗位上下文任务解释后的领域结果。 */
export type JobDescriptionExtractionResult = {
  /** 从岗位描述动态提取的字段。 */
  extractedInfo: ExtractedJobInfo;
  /** 自动生成的面试标题。 */
  generatedTitle: string;
  /** 界面展示的一句话摘要。 */
  compactSummary: string;
  /** 注入系统 Prompt 的格式化上下文。 */
  contextPrompt: string;
  /** 当前请求版本化的内容质量；旧兼容结果可以缺失。 */
  quality?: TaskResultQuality;
  /** 仅供 Debug 和诊断消费的字段级信息。 */
  qualityDiagnostics?: ExtractionQualityDiagnostics;
  /** Provider 返回的推理过程，仅在内存中使用。 */
  reasoning?: string;
  /** 实际执行请求的 Provider。 */
  provider?: { id: string; displayName: string };
  /** 实际执行请求的模型。 */
  model?: string;
};
