// Tracks stream output observation and token telemetry lifecycle for one AI task execution.
import type {
  AiProviderSource,
  AiProviderTransportResult,
  AiTaskStreamEvent,
  AiTaskType,
  AiTokenTelemetry,
  AiUsage,
} from 'lib/ai/types';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { UsageLedger } from '../usage/UsageLedger';
import { createStreamTelemetryProcessor } from './aiStreamTelemetryProcessor';
import type {
  AiTokenTelemetryLifecycle,
  AiTokenTelemetryUpdate,
} from './aiTokenTelemetryStore';

/**
 * Creates stream-aware token telemetry handlers for one request execution.
 * Uses unified StreamTelemetryProcessor for all telemetry tracking.
 * Eliminates duplicate calculator instances by centralizing all tracking in processor.
 */
export const createAiTaskTelemetry = (input: {
  /** 当前请求在遥测与 token 账本中的稳定键。 */
  requestKey: string;
  /** 用于区分并发会话的请求作用域。 */
  scopeKey?: string;
  /** 用于把本次请求归入业务链路的分组键。 */
  groupId?: string;
  /** 当前请求的稳定任务类型。 */
  taskType?: AiTaskType;
  /** 当前请求实际采用的模型。 */
  model?: string;
  /** 中文：当前请求实际选择的 Provider 标识。 */
  providerId?: string;
  /** 当前请求实际采用的 Provider 来源。 */
  providerSource?: AiProviderSource;
  /** 请求开始时的输入、输出 token 估算。 */
  tokenTelemetry: AiTokenTelemetry;
  /** 遥测变化通知，用于更新 Renderer 展示。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 中文：把 LLM 用量事件交给能力无关的公共观察器。 */
  onCapabilityUsageEvent?: AiCapabilityUsageObserver;
  /** 原样转发统一任务生命周期事件。 */
  onStreamEvent?: (event: AiTaskStreamEvent) => void;
  /** 请求账本；成功和失败都必须在结束前完成封存。 */
  ledger?: UsageLedger;
}) => {
  // 中文：reasoning 也是输出证据，但只有正文增量存在时才跳过最终 raw result。
  let streamOutputObserved = false;
  let streamTextObserved = false;

  // Use unified telemetry processor as the single source of truth
  const processor = createStreamTelemetryProcessor({
    requestKey: input.requestKey,
    scopeKey: input.scopeKey,
    groupId: input.groupId,
    taskType: input.taskType,
    model: input.model ?? input.tokenTelemetry.model,
    providerSource: input.providerSource ?? input.tokenTelemetry.providerSource,
    estimatedInputTokens: input.tokenTelemetry.estimatedInputTokens,
    estimatedOutputTokens: input.tokenTelemetry.estimatedOutputTokens,
    onUpdate: input.onTokenTelemetryChange ?? (() => {}),
    providerId: input.providerId,
    onCapabilityUsageEvent: input.onCapabilityUsageEvent,
  });

  return {
    onStreamEvent: (event: AiTaskStreamEvent) => {
      if (event.type === 'text-delta') {
        streamOutputObserved = true;
        if (event.delta.text) {
          streamTextObserved = true;
        }
        processor.onTextDelta({
          text: event.delta.text,
          reasoning: event.delta.reasoning,
        });
      }
      input.onStreamEvent?.(event);
    },
    observeRawResult: (
      result: Pick<AiProviderTransportResult, 'rawText' | 'reasoning'>
    ) => {
      if (streamTextObserved) return;
      processor.observeRawResult(result);
    },
    complete: (
      usage?: AiUsage,
      provider?: { id: string; displayName: string },
      model?: string
    ) => {
      // Freeze ledger BEFORE processor.onComplete so telemetry channel emits frozen values
      if (input.ledger && usage && !input.ledger.isFrozen()) {
        input.ledger.freeze(usage, 'provider');
      }
      processor.onComplete(usage, provider, model);
    },
    fail: (
      /** 失败、取消或超时的公共终态。 */
      lifecycle: Exclude<
        AiTokenTelemetryLifecycle,
        'active' | 'completed' | 'discarded'
      >,
      /** Provider 在失败前已经返回的原生用量；缺失时使用公共估算。 */
      usage?: AiUsage
    ) => {
      processor.onFailure(lifecycle, usage);
    },
    discard: () => {
      processor.onDiscard();
    },
    getStreamOutputObserved: () => streamOutputObserved,
    /** 中文：仅判断是否已经收到正文，reasoning-only 仍需接收最终 raw result。 */
    getStreamTextObserved: () => streamTextObserved,
    snapshot: () => processor.snapshot(),
    /** 中文：公共 Operation 使用同一个观察器发送终态用量事件。 */
    onCapabilityUsageEvent: input.onCapabilityUsageEvent,
  };
};
