// Generic token telemetry calculator for stream output and reasoning tracking.

import { mergeAiUsageIntoTokenTelemetry } from './aiTokenTelemetry';
import { estimateTextTokens } from './estimateTextTokens';
import { createIncrementalTextTokenCounter } from './incrementalTextTokenCounter';
import type { AiProviderSource, AiTokenTelemetry, AiUsage } from './types';

export type TokenTelemetryCalculator = {
  /** 观察文本增量，并按增量模式累计输出 token。 */
  observeTextChunk: (text: string) => AiTokenTelemetry;
  /** 观察完整文本状态，并替换之前的正文状态。 */
  observeTextState: (text: string) => AiTokenTelemetry;
  /** 观察完整 reasoning 状态，并替换之前的 reasoning 状态。 */
  observeReasoningState: (text: string) => AiTokenTelemetry;
  /** 观察等待型请求的最终原始文本和 reasoning。 */
  observeRawResult: (result: {
    /** Provider 返回的最终原始文本。 */
    rawText?: string;
    /** Provider 返回的最终 reasoning 文本。 */
    reasoning?: string;
  }) => AiTokenTelemetry;
  /** 流结束后对最终完整文本执行一次精确 token 计算。 */
  finalizeOutputTokens: () => AiTokenTelemetry;
  /** 使用 Provider 原生用量覆盖公共估算。 */
  onProviderUsage: (usage?: AiUsage) => AiTokenTelemetry;
  /** 在终态确认 Provider 实际使用的模型。 */
  setModel: (model?: string) => AiTokenTelemetry;
  /** 设置用于页面展示和 Debug 的 Provider 信息。 */
  setProvider: (provider: {
    /** Provider 稳定内部标识。 */
    id: string;
    /** Provider 展示名称。 */
    displayName: string;
  }) => AiTokenTelemetry;
  /** 获取当前请求的 telemetry 快照。 */
  snapshot: () => AiTokenTelemetry;
};

/** Token telemetry 计算器依赖；测试可注入确定性的 token 估算器。 */
type TokenTelemetryCalculatorDependencies = {
  /** 对单个新增文本片段或最终完整文本计算 token 数。 */
  estimateTokens?: (text: string) => number;
};

/**
 * Creates a token telemetry calculator with explicit accumulation modes.
 *
 * Design principles:
 * 1. Caller decides accumulation strategy (chunk vs state)
 * 2. All state-based observations REPLACE accumulated text
 * 3. Only chunk-based observations APPEND to accumulated text
 * 4. reasoning is always state-based (provider sends full text)
 */
export const createTokenTelemetryCalculator = (
  /** 请求开始时已有的输入、输出 token 估算基线。 */
  initial: {
    /** 请求开始时已解析的模型。 */
    model?: string;
    /** 请求开始时已解析的 Provider 来源。 */
    providerSource?: AiProviderSource;
    /** 请求开始时的输入 token 估算。 */
    estimatedInputTokens: number;
    /** 请求开始时的输出 token 估算。 */
    estimatedOutputTokens: number;
  },
  /** token 计算依赖；生产使用 js-tiktoken，测试可注入替身。 */
  dependencies: TokenTelemetryCalculatorDependencies = {}
): TokenTelemetryCalculator => {
  const estimateTokens = dependencies.estimateTokens ?? estimateTextTokens;
  let telemetry: AiTokenTelemetry = {
    ...(initial.model ? { model: initial.model } : {}),
    ...(initial.providerSource
      ? { providerSource: initial.providerSource }
      : {}),
    estimatedInputTokens: initial.estimatedInputTokens,
    estimatedOutputTokens: initial.estimatedOutputTokens,
    source: 'estimated',
  };
  const contentCounter = createIncrementalTextTokenCounter({ estimateTokens });
  const reasoningCounter = createIncrementalTextTokenCounter({
    estimateTokens,
  });
  let outputFinalized = false;

  const updateOutputTokens = (
    /** 可选的最终精确 token 数；缺省时使用流式增量估算。 */
    exactTokens?: number
  ): AiTokenTelemetry => {
    const tokens =
      exactTokens ??
      reasoningCounter.snapshot().tokens + contentCounter.snapshot().tokens;
    if (tokens > 0) {
      telemetry = {
        ...telemetry,
        actualOutputTokens: tokens,
      };
    }
    return telemetry;
  };

  return {
    /** Append incremental chunk (for text-delta streams) */
    observeTextChunk: (text: string) => {
      outputFinalized = false;
      contentCounter.appendChunk(text);
      return updateOutputTokens();
    },

    /** 观察完整文本状态，并替换之前的正文状态。 */
    observeTextState: (text: string) => {
      outputFinalized = false;
      contentCounter.observeState(text);
      return updateOutputTokens();
    },

    /** Replace with complete reasoning state */
    observeReasoningState: (text: string) => {
      outputFinalized = false;
      reasoningCounter.observeState(text);
      return updateOutputTokens();
    },

    observeRawResult: result => {
      const parts = [result.reasoning, result.rawText].filter(
        (value): value is string =>
          typeof value === 'string' && value.length > 0
      );
      if (parts.length === 0) return telemetry;
      const combinedText = parts.join('\n');
      reasoningCounter.reset();
      const content = contentCounter.replaceFinal(combinedText);
      outputFinalized = true;
      return updateOutputTokens(content.tokens);
    },

    finalizeOutputTokens: () => {
      if (outputFinalized) {
        return telemetry;
      }
      outputFinalized = true;
      const totalText = `${reasoningCounter.snapshot().text}\n${
        contentCounter.snapshot().text
      }`.trim();
      return updateOutputTokens(totalText ? estimateTokens(totalText) : 0);
    },

    onProviderUsage: (usage?: AiUsage) => {
      telemetry = mergeAiUsageIntoTokenTelemetry(telemetry, usage);
      return telemetry;
    },

    setModel: (model?: string) => {
      if (!model) return telemetry;
      telemetry = { ...telemetry, model };
      return telemetry;
    },

    setProvider: (provider: { id: string; displayName: string }) => {
      telemetry = {
        ...telemetry,
        provider,
      };
      return telemetry;
    },

    snapshot: () => telemetry,
  };
};
