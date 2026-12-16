// AI 任务结果解析模块：只负责结果契约解释和部分结果恢复，不编排请求生命周期。

import { annotateAiTaskFailure } from 'lib/ai/aiTaskFailure';
import type {
  AiTaskPartialRecoveryInput,
  AiTaskResultResolution,
} from 'lib/ai/taskSpecs/AiTaskResultContract';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type { AiTaskRequestContext } from 'lib/ai/types';
import { isAiTimeoutError, isCancelledError } from './aiRequestErrors';
import {
  type AiTaskDeliveredOutcome,
  type AiTaskTerminalReason,
  createAiTaskOutcome,
} from './aiTaskOutcome';

/**
 * 解析一次 Provider 原始结果；等待型和流式任务完成事件共享此入口。
 */
export const resolveAiTaskResolution = <
  TTaskInput,
  TPreparedInput,
  TRawResult,
  TResult,
>(
  /** 当前任务的请求组装和结果处理契约。 */
  spec: AiTaskSpec<TTaskInput, TPreparedInput, TRawResult, TResult>,
  /** Provider 返回的原始结果。 */
  rawResult: TRawResult
): AiTaskResultResolution<TResult> => {
  try {
    return spec.resultContract.resolve(rawResult);
  } catch (error) {
    throw annotateAiTaskFailure(error, 'task_interpret');
  }
};

/** 中文：等待与流式 done 共用完成解释；长度结束仍通过原契约恢复可用内容。 */
export const resolveAiTaskCompletedOutcome = <
  TTaskInput,
  TPreparedInput,
  TRawResult,
  TResult,
>(input: {
  /** 中文：任务唯一的完整/部分结果契约。 */
  spec: AiTaskSpec<TTaskInput, TPreparedInput, TRawResult, TResult>;
  /** 中文：Adapter 归一化后的原始结果，公共层只读取 completion 与原文。 */
  rawResult: TRawResult;
  /** 中文：Provider 已确认的请求身份，不从最新设置读取。 */
  requestContext?: Partial<AiTaskRequestContext>;
}): AiTaskDeliveredOutcome<TResult> => {
  const raw =
    input.rawResult && typeof input.rawResult === 'object'
      ? (input.rawResult as {
          completion?: { state?: string; finishReason?: string };
          rawText?: string;
          reasoning?: string;
        })
      : undefined;
  const length =
    raw?.completion?.state === 'truncated' ||
    raw?.completion?.finishReason === 'length';
  const cause = length
    ? Object.assign(new Error('AI generation limit reached'), {
        code: 'ai_generation_limit_reached',
      })
    : undefined;
  try {
    return createAiTaskOutcome({
      resolution: resolveAiTaskResolution(input.spec, input.rawResult),
      terminalReason: length ? 'length' : 'completed',
      requestContext: input.requestContext,
      ...(cause ? { cause } : {}),
    });
  } catch (error) {
    if (!length) throw error;
    const recovered = tryRecoverAiTaskOutcome({
      spec: input.spec,
      input: raw?.rawText
        ? {
            rawText: raw.rawText,
            ...(raw.reasoning ? { reasoning: raw.reasoning } : {}),
          }
        : undefined,
      terminalReason: 'length',
      cause,
      requestContext: input.requestContext,
    });
    if (recovered) return recovered;
    throw cause;
  }
};

/** 由请求错误中的安全流快照提取任务契约可尝试恢复的原始内容。 */
export const extractAiTaskPartialRecoveryInput = (
  /** Provider、取消或超时错误。 */
  error: unknown
): AiTaskPartialRecoveryInput | undefined => {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const streamDebug = (error as { streamDebug?: unknown }).streamDebug;
  if (typeof streamDebug !== 'object' || streamDebug === null) {
    return undefined;
  }
  const source = streamDebug as {
    accumulatedContent?: unknown;
    rawText?: unknown;
    reasoning?: unknown;
  };
  const rawText =
    typeof source.accumulatedContent === 'string'
      ? source.accumulatedContent
      : typeof source.rawText === 'string'
        ? source.rawText
        : undefined;
  if (rawText === undefined || rawText.trim().length === 0) {
    return undefined;
  }
  return {
    rawText,
    ...(typeof source.reasoning === 'string' && source.reasoning.length > 0
      ? { reasoning: source.reasoning }
      : {}),
  };
};

/** 将公共错误映射为结果恢复使用的终止原因。 */
export const resolveAiTaskTerminalReason = (
  /** 当前请求的原始或归一化错误。 */
  error: unknown
): AiTaskTerminalReason => {
  if (isAiTimeoutError(error)) {
    return 'timeout';
  }
  if (isCancelledError(error)) {
    return 'cancelled';
  }
  return 'transport_error';
};

/** 通过结果契约恢复一次可交付的部分结果。 */
export const tryRecoverAiTaskOutcome = <
  TTaskInput,
  TPreparedInput,
  TRawResult,
  TResult,
>(input: {
  /** 当前任务的结果处理规格。 */
  spec: AiTaskSpec<TTaskInput, TPreparedInput, TRawResult, TResult>;
  /** Provider 中止前累计的原始文本和 reasoning；没有快照时不恢复。 */
  input?: AiTaskPartialRecoveryInput;
  /** 当前结果交付前请求最终结束的公共原因。 */
  terminalReason: AiTaskTerminalReason;
  /** 结果由失败恢复得到时保留原始失败原因。 */
  cause?: unknown;
  /** 中文：Provider 已确认的真实请求上下文。 */
  requestContext?: Partial<AiTaskRequestContext>;
}): AiTaskDeliveredOutcome<TResult> | undefined => {
  if (!input.input) {
    return undefined;
  }
  try {
    const resolution = input.spec.resultContract.recoverPartial?.(input.input);
    return resolution
      ? createAiTaskOutcome({
          resolution,
          terminalReason: input.terminalReason,
          cause: input.cause,
          requestContext: input.requestContext,
        })
      : undefined;
  } catch {
    return undefined;
  }
};
