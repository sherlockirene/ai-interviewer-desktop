// Unified stream telemetry processor for all AI streaming operations.
// Provides deduplication and incremental tracking for token telemetry.

import { createStreamTokenEstimateScheduler } from 'lib/ai/streamTokenEstimateScheduler';
import { createTokenTelemetryCalculator } from 'lib/ai/tokenTelemetryCalculator';
import type {
  AiProviderSource,
  AiTaskType,
  AiTokenTelemetry,
  AiUsage,
} from 'lib/ai/types';
import type {
  AiCapabilityUsageEvent,
  AiCapabilityUsageObserver,
} from 'shared/ai/capabilityUsage';
import type {
  AiTokenTelemetryLifecycle,
  AiTokenTelemetryUpdate,
} from './aiTokenTelemetryStore';

export type StreamTelemetryProcessorConfig = {
  /** 当前单次请求的稳定键。 */
  requestKey: string;
  /** 当前请求所属的会话或请求作用域。 */
  scopeKey?: string;
  /** 当前请求所属的业务分组。 */
  groupId?: string;
  /** 当前请求的稳定任务类型。 */
  taskType?: AiTaskType;
  /** 当前请求实际采用的模型。 */
  model?: string;
  /** 中文：当前请求实际选择的 Provider 标识。 */
  providerId?: string;
  /** 当前请求实际采用的 Provider 来源。 */
  providerSource?: AiProviderSource;
  /** 请求开始时的输入 token 估算。 */
  estimatedInputTokens: number;
  /** 请求开始时的输出 token 估算。 */
  estimatedOutputTokens: number;
  /** 向公共 telemetry store 或 Renderer 发布快照。 */
  onUpdate: (update: AiTokenTelemetryUpdate) => void;
  /** 可选的 Provider 展示信息；通常在终态由 onComplete 提供。 */
  provider?: { id: string; displayName: string };
  /** 中文：将流式 token 快照投影为公共能力用量事件。 */
  onCapabilityUsageEvent?: AiCapabilityUsageObserver;
};

export type StreamTelemetryProcessor = {
  /** 处理原始文本增量；不依赖任何任务字段。 */
  onTextDelta: (delta: { text: string; reasoning?: string }) => void;
  /** 观察没有流式增量的最终原始结果。 */
  observeRawResult: (result: {
    /** Provider 返回的最终原始文本。 */
    rawText?: string;
    /** Provider 返回的最终 reasoning 文本。 */
    reasoning?: string;
  }) => void;
  /** 以最终 Provider 用量和 Provider 信息完成请求。 */
  onComplete: (
    /** Provider 原生用量；缺失时使用公共估算。 */
    usage?: AiUsage,
    /** 实际完成请求的 Provider。 */
    provider?: { id: string; displayName: string },
    /** 实际完成请求的模型。 */
    model?: string
  ) => void;
  /** 以失败、取消或超时终止本次 telemetry。 */
  onFailure: (
    /** 中文：失败、取消或超时的公共终态。 */
    lifecycle: Exclude<
      AiTokenTelemetryLifecycle,
      'active' | 'completed' | 'discarded'
    >,
    /** 中文：Provider 在失败前已经返回的原生用量；缺失时使用公共估算。 */
    usage?: AiUsage
  ) => void;
  /** 丢弃本次请求并停止后续估算与发布。 */
  onDiscard: () => void;
  /** 获取当前请求的 telemetry 快照。 */
  snapshot: () => AiTokenTelemetry;
};

/**
 * Creates a unified stream telemetry processor.
 *
 * Design principles:
 * 1. All AI streaming operations (Q&A, extraction) use the same telemetry logic
 * 2. Deduplication prevents double-counting when providers emit full reasoning state
 * 3. Incremental accumulation is based on raw text, not task-specific fields
 */
export const createStreamTelemetryProcessor = (
  config: StreamTelemetryProcessorConfig
): StreamTelemetryProcessor => {
  const calculator = createTokenTelemetryCalculator({
    model: config.model,
    providerSource: config.providerSource,
    estimatedInputTokens: config.estimatedInputTokens,
    estimatedOutputTokens: config.estimatedOutputTokens,
  });
  let terminal = false;

  const createActiveUsageEvent = (
    /** 中文：当前流式 token 观察快照。 */
    snapshot: AiTokenTelemetry
  ): AiCapabilityUsageEvent => {
    const inputQuantity =
      snapshot.actualInputTokens ?? snapshot.estimatedInputTokens;
    const outputQuantity =
      snapshot.actualOutputTokens ?? snapshot.estimatedOutputTokens;
    return {
      domain: 'ai',
      operation: 'generate_answer',
      providerId: config.providerId ?? snapshot.provider?.id ?? 'unknown',
      model: snapshot.model ?? config.model,
      source: config.providerSource ?? 'byok',
      requestKey: config.requestKey,
      scopeKey: config.scopeKey,
      groupId: config.groupId,
      taskType: config.taskType,
      phase: 'active',
      state: 'started',
      usage: {
        unit: 'token',
        quantity: inputQuantity + outputQuantity,
        inputQuantity,
        outputQuantity,
      },
      usageSource:
        snapshot.source === 'provider_usage' ? 'provider' : 'estimated',
    };
  };

  const publish = (lifecycle: AiTokenTelemetryLifecycle) => {
    config.onUpdate({
      requestKey: config.requestKey,
      scopeKey: config.scopeKey,
      groupId: config.groupId,
      taskType: config.taskType,
      lifecycle,
      snapshot: lifecycle === 'discarded' ? null : calculator.snapshot(),
    });
    if (lifecycle === 'active') {
      const snapshot = calculator.snapshot();
      if (snapshot) {
        try {
          config.onCapabilityUsageEvent?.(createActiveUsageEvent(snapshot));
        } catch {
          // 中文：公共用量观察器异常不能阻断流式 token 统计和业务输出。
        }
      }
    }
  };

  const scheduler = createStreamTokenEstimateScheduler({
    onFlush: batch => {
      if (batch.text) {
        calculator.observeTextChunk(batch.text);
      }
      if (batch.reasoning !== undefined && batch.reasoning) {
        calculator.observeReasoningState(batch.reasoning);
      }
      if (!terminal) {
        publish('active');
      }
    },
  });

  return {
    onTextDelta: (delta: { text: string; reasoning?: string }) => {
      if (terminal) return;
      scheduler.append(delta);
    },

    observeRawResult: result => {
      if (terminal) return;
      scheduler.flush();
      calculator.observeRawResult(result);
    },

    onComplete: (
      usage?: AiUsage,
      provider?: { id: string; displayName: string },
      model?: string
    ) => {
      if (terminal) return;
      terminal = true;
      scheduler.flush();
      // Store provider info BEFORE calling onProviderUsage to ensure it's in the final snapshot
      if (provider) {
        calculator.setProvider(provider);
      }
      calculator.setModel(model);
      if (typeof usage?.outputQuantity !== 'number') {
        calculator.finalizeOutputTokens();
      }
      calculator.onProviderUsage(usage);
      publish('completed');
    },

    onFailure: (lifecycle, usage) => {
      if (terminal) return;
      terminal = true;
      scheduler.flush();
      if (usage) {
        calculator.onProviderUsage(usage);
      }
      publish(lifecycle);
    },

    onDiscard: () => {
      if (terminal) return;
      terminal = true;
      scheduler.cancel();
      publish('discarded');
    },

    snapshot: () => calculator.snapshot(),
  };
};
