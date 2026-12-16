// Shared visibility rule for persisted resume and job extraction results.

import type { TaskResultQuality } from 'lib/ai/resultQuality/taskResultQuality';
import type { ExtractionStatus } from '../../hooks/interviewContextSessionState';

/** 简历或岗位持久化结果中用于判断是否有可展示内容的最小结构。 */
export type ContextResultVisibilityInput = {
  /** 经过任务结果契约清洗后的结构字段。 */
  extractedInfo?: Record<string, unknown>;
  /** 面向用户展示的一句话摘要。 */
  compactSummary?: string;
  /** 提取时绑定的版本化质量结果。 */
  extractionQuality?: TaskResultQuality;
};

/** 判断上下文是否有结构字段、摘要或非空质量状态可供展示。 */
export const hasVisibleContextResult = (
  /** 简历或岗位持久化结果；旧会话可以缺失质量字段。 */
  info: ContextResultVisibilityInput | null | undefined
): boolean =>
  Boolean(
    (info?.extractedInfo && Object.keys(info.extractedInfo).length > 0) ||
      info?.compactSummary?.trim() ||
      (info?.extractionQuality && info.extractionQuality.state !== 'empty')
  );

const RECOVERABLE_CONTEXT_STATUSES: readonly ExtractionStatus[] = [
  'error',
  'partial',
  'persistence_failed',
];

/** 判断当前侧是否有应保留给用户处理的终态。 */
export const hasRecoverableContextState = (input: {
  /** 当前侧的提取状态。 */
  status: ExtractionStatus;
  /** 当前侧是否仍保留原始简历或岗位文本。 */
  hasRawSource: boolean;
  /** 当前侧是否已经有可展示结果。 */
  hasVisibleResult: boolean;
}): boolean =>
  RECOVERABLE_CONTEXT_STATUSES.includes(input.status) &&
  (input.hasRawSource || input.hasVisibleResult);

/**
 * 判断结果卡是否应该挂载；没有原文、结果或进行中请求时由上传输入接管。
 */
export const shouldRenderContextResultCard = (input: {
  /** 当前侧的提取状态。 */
  status: ExtractionStatus;
  /** 当前侧是否仍保留原始简历或岗位文本。 */
  hasRawSource: boolean;
  /** 当前侧是否已经有可展示结果。 */
  hasVisibleResult: boolean;
  /** 当前流式快照是否已经产生可展示文本。 */
  hasStreamContent: boolean;
  /** 当前侧是否存在进行中的提取请求。 */
  isLoading: boolean;
  /** 当前侧是否处于原文编辑模式。 */
  isRawEditing: boolean;
  /** 当前侧是否处于结构化结果编辑模式。 */
  isStructuredEditing: boolean;
}): boolean =>
  input.isLoading ||
  input.isRawEditing ||
  input.isStructuredEditing ||
  input.hasVisibleResult ||
  input.hasStreamContent ||
  (input.hasRawSource && RECOVERABLE_CONTEXT_STATUSES.includes(input.status));
