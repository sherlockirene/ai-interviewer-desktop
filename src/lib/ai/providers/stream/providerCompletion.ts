import type { AiProviderCompletion } from '../../types';

const COMPLETED_FINISH_REASONS = new Set([
  'stop',
  'end_turn',
  'stop_sequence',
  'tool_calls',
  'function_call',
  'eos_token',
  'completed',
]);

const TRUNCATED_FINISH_REASONS = new Set([
  'length',
  'max_tokens',
  'max_output_tokens',
  'content_filter',
]);

/**
 * 将不同 Provider 的结束原因映射为统一 transport 生命周期状态。
 * `explicitEnd` 只表示协议明确结束但未携带结束原因，不表示任务成功。
 */
export const normalizeProviderCompletion = (
  /** Provider 原始结束原因；中间帧通常为空或为 null。 */
  finishReason?: unknown,
  /** 是否收到协议明确的结束事件。 */
  explicitEnd = false
): AiProviderCompletion | undefined => {
  const rawReason =
    typeof finishReason === 'string' ? finishReason.trim() : undefined;
  const normalizedReason = rawReason?.toLowerCase();

  if (!normalizedReason || normalizedReason === 'null') {
    return explicitEnd ? { state: 'completed' } : undefined;
  }
  if (COMPLETED_FINISH_REASONS.has(normalizedReason)) {
    return { state: 'completed', finishReason: rawReason };
  }
  if (TRUNCATED_FINISH_REASONS.has(normalizedReason)) {
    return { state: 'truncated', finishReason: rawReason };
  }
  return { state: 'unknown', finishReason: rawReason };
};
