// Shared validator for structured AI answer payloads.
import type { AiAnswer } from './types';

/**
 * 中文注释：创建由问答任务解释器消费的稳定结果错误，避免公共层解析业务文案。
 * @param message 当前问答结构校验失败的可诊断消息。
 */
const createInvalidAiResultError = (message: string): Error & {
  /** 中文注释：面向公共错误契约的稳定错误码。 */
  code: 'invalid_ai_result';
  /** 中文注释：当前结果不可展示的稳定原因。 */
  reason: 'empty_response';
} => {
  const error = new Error(message) as Error & {
    code: 'invalid_ai_result';
    reason: 'empty_response';
  };
  error.code = 'invalid_ai_result';
  error.reason = 'empty_response';
  return error;
};

/**
 * 中文注释：统一校验 AI 结构化答案，保持 provider 错误语义稳定。
 */
export const validateStructuredAiAnswer = (
  /** 中文注释：问答任务解释器归一化后的结构化答案。 */
  answer: AiAnswer | undefined
): AiAnswer => {
  if (!answer) {
    throw createInvalidAiResultError('AI provider returned no answer.');
  }
  if (!answer.summary.trim()) {
    throw createInvalidAiResultError('AI provider returned empty summary.');
  }
  if (!Array.isArray(answer.keyPoints) || answer.keyPoints.length === 0) {
    throw createInvalidAiResultError('AI provider returned empty key points.');
  }
  if (answer.keyPoints.some(point => point.trim().length === 0)) {
    throw createInvalidAiResultError(
      'AI provider returned invalid key points.'
    );
  }
  if (!answer.explanation || answer.explanation.trim().length === 0) {
    throw createInvalidAiResultError('AI provider returned empty explanation.');
  }
  return answer;
};
