import type { TaskResultQuality } from 'lib/ai/resultQuality/taskResultQuality';
import { isCancelledError } from 'renderer/application/flows/ai/aiRequestErrors';

export { isCancelledError };

export const isNetworkError = (error: unknown): boolean => {
  if (isCancelledError(error)) {
    return false;
  }
  const source =
    error instanceof Error
      ? (error as Error & {
          code?: string;
          reason?: string;
          cancelReason?: string;
          message: string;
        })
      : error && typeof error === 'object'
        ? (error as {
            code?: string;
            reason?: string;
            cancelReason?: string;
            message?: string;
          })
        : null;
  if (!source) return false;
  return (
    source.code === 'network' ||
    source.code === 'timeout' ||
    source.code === 'retryable' ||
    source.reason === 'timeout' ||
    source.cancelReason === 'timeout' ||
    source.message?.includes('ECONNREFUSED') === true ||
    source.message?.includes('ETIMEDOUT') === true
  );
};

export const createResultFromRawText = (text: string) => ({
  answer: { summary: text, keyPoints: [], explanation: '' },
  rawText: text,
});

export const hasExtractedData = (result: {
  extractedInfo?: Record<string, unknown> | null;
}): boolean =>
  Boolean(result.extractedInfo && Object.keys(result.extractedInfo).length > 0);

/** 可供会话展示或恢复的上下文提取结果最小形状。 */
type MeaningfulExtractionResult = {
  /** 递归清洗后的结构字段。 */
  extractedInfo?: Record<string, unknown> | null;
  /** 面向用户展示的有效摘要。 */
  compactSummary?: string | null;
  /** 仅供后续请求使用的内部上下文，不单独构成可见成功。 */
  contextPrompt?: string | null;
  /** 新质量契约给出的语义状态；旧结果可以缺失。 */
  quality?: TaskResultQuality | null;
};

/**
 * 判断上下文任务是否具有可见有效内容。
 *
 * 新结果以版本化质量状态为准；旧结果兼容结构字段或有效摘要，不把内部
 * contextPrompt 当作成功内容。
 */
export const hasMeaningfulExtractionResult = (
  /** 已由任务解释器处理的上下文结果。 */ result: MeaningfulExtractionResult
): boolean => {
  if (result.quality) {
    return result.quality.state !== 'empty';
  }
  return (
    hasExtractedData(result) ||
    Boolean(
      typeof result.compactSummary === 'string' && result.compactSummary.trim()
    )
  );
};
