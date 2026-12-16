// 执行统一 Provider transport，并集中处理流式失败策略。
import type { Logger } from 'lib/logger/Logger';
import type { AiProviderTransport } from './AiProvider';
import type {
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
  AiTaskStreamFallback,
} from './types';
import { requireProviderTextResult } from './providerTransportResultValidation';

/**
 * Provider transport 的流式生命周期回调；不携带任何业务任务字段。
 */
export type AiProviderTransportStreamHooks = {
  /** 接收供应商协议解析后的原始文本增量。 */
  onTextDelta?: (delta: AiRawResultDelta) => void;
  /** 通知上层本次请求发生了同一任务的一次性回退。 */
  onFallback?: (payload: AiTaskStreamFallback) => void;
};

const containsTransportFailureSignal = (value: unknown): boolean => {
  if (typeof value !== 'string') {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return false;
  }
  return (
    normalized.includes('econnrefused') ||
    normalized.includes('err_connection_refused') ||
    normalized.includes('fetch failed') ||
    normalized.includes('failed to fetch') ||
    normalized.includes('enotfound') ||
    normalized.includes('ehostunreach') ||
    normalized.includes('etimedout') ||
    normalized.includes('err_network')
  );
};

/**
 * 取消和明确网络传输失败不重复请求；未分类的 stream transport 错误允许同任务回退。
 */
export const defaultAiServiceStreamFallbackPolicy = (
  /** Provider 流式 transport 抛出的原始错误。 */
  error: unknown
): 'fallback' | 'throw' => {
  if (!(error instanceof Error)) {
    return 'fallback';
  }
  if (error.name === 'AbortError') {
    return 'throw';
  }
  if (containsTransportFailureSignal(error.message)) {
    return 'throw';
  }
  const cause = (error as { cause?: unknown }).cause;
  if (cause && typeof cause === 'object') {
    const code = (cause as { code?: unknown }).code;
    const message = (cause as { message?: unknown }).message;
    if (
      containsTransportFailureSignal(code) ||
      containsTransportFailureSignal(message)
    ) {
      return 'throw';
    }
  }
  return 'fallback';
};

/**
 * 执行统一 Provider transport；流失败时最多回到同一任务的一次性请求。
 */
export const executeAiProviderTransportRequest = async (input: {
  /** 当前 Provider 的协议 transport 实现。 */
  provider: AiProviderTransport;
  /** 已由任务规格组装完成的供应商请求。 */
  request: AiProviderRequest;
  /** 用于记录 fallback 决策的日志器。 */
  logger?: Logger;
  /** transport 增量和 fallback 生命周期回调。 */
  streamHooks?: AiProviderTransportStreamHooks;
  /** 当前 Provider 的 stream fallback 策略。 */
  streamFallbackPolicy?: (error: unknown) => 'fallback' | 'throw';
}): Promise<AiProviderTransportResult> => {
  if (!input.provider.generateStream || !input.streamHooks?.onTextDelta) {
    return requireProviderTextResult(
      await input.provider.generate(input.request)
    );
  }

  let hasEmittedTextDelta = false;
  try {
    return requireProviderTextResult(
      await input.provider.generateStream(
        input.request,
        /** 将协议层原始文本增量转交给统一任务流。 */
        delta => {
          if (delta.text.length > 0) {
            hasEmittedTextDelta = true;
          }
          input.streamHooks?.onTextDelta?.(delta);
        }
      )
    );
  } catch (error) {
    if (hasEmittedTextDelta) {
      input.logger?.info('ai.provider.transport-partial-no-fallback', {
        reason: 'stream_partial_content',
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
    const decision = input.streamFallbackPolicy
      ? input.streamFallbackPolicy(error)
      : defaultAiServiceStreamFallbackPolicy(error);
    input.logger?.info('ai.provider.transport-fallback-decision', {
      fallbackDecision: decision,
      fallbackReason: error instanceof Error ? error.message : String(error),
      attemptCount: 1,
    });
    if (decision !== 'fallback') {
      throw error;
    }
    const fallbackMessage =
      error instanceof Error ? error.message : String(error);
    input.logger?.warn('ai.provider.transport-fallback', {
      reason: 'stream_failed',
      message: fallbackMessage,
      fallbackDecision: decision,
      attemptCount: 2,
    });
    input.streamHooks?.onFallback?.({
      reason: 'stream_failed',
      message: fallbackMessage,
    });
    return requireProviderTextResult(
      await input.provider.generate(input.request)
    );
  }
};
