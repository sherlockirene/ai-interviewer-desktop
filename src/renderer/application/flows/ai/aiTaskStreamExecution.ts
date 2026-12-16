// 中文：流式 AI 任务执行；完整拥有增量调度、部分恢复和终态协调。

import {
  annotateAiTaskFailure,
  toAiTaskStreamError,
} from 'lib/ai/aiTaskFailure';
import { createAiStreamDeliveryScheduler } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type { AiStreamDeliveryStats } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type {
  AiProviderTransportResult,
  AiQuestionInput,
  AiRawResultDelta,
  AiRequestResourcePolicy,
  AiTaskStreamError,
  AiTaskStreamFallback,
  AiTaskStreamSession,
} from 'lib/ai/types';
import { isAiTimeoutError, isCancelledError } from './aiRequestErrors';
import type { AiTaskExecutionDeps } from './aiRequestFlowTypes';
import {
  createAiTaskPresentationPublisher,
  createAiTaskPresentationScope,
  createAiTaskPresentationTerminalCoordinator,
  publishAiTaskStreamPreflightFailure,
} from './aiTaskExecutionPresentation';
import type { AiTaskLifecycle } from './aiTaskLifecycle';
import {
  type AiTaskDeliveredOutcome,
  type AiTaskDiscardedOutcome,
  type AiTaskOutcome,
  createAiTaskDiscardedOutcome,
  createAiTaskFailedOutcome,
} from './aiTaskOutcome';
import type { AiTaskPresentationFinalizer } from './aiTaskPresentationStore';
import {
  buildAiTaskRequestContext,
  createAiTaskLifecycleForUnpreparedInput,
  createAiTaskLifecycleFromPreparedInput,
  prepareAiTaskRequest,
} from './aiTaskRequestPreparation';
import {
  extractAiTaskPartialRecoveryInput,
  resolveAiTaskCompletedOutcome,
  resolveAiTaskTerminalReason,
  tryRecoverAiTaskOutcome,
} from './aiTaskResultResolver';
import { startAiTransportStream } from './aiTaskTransport';
import {
  type AiTaskUserFacingNotificationContext,
  getAiTaskUserFacingStateRegistry,
} from './aiTaskUserFacingState';

/** 统一 TaskRunner 对外投递的任务级流事件；完成事件已经完成 TaskSpec 解释。 */
export type UnifiedAiTaskStreamEvent<TResult> =
  | {
      /** 当前任务的展示增量，类型由 TaskSpec 的投影决定。 */
      type: 'text-delta';
      /** 当前任务的展示增量。 */
      delta: unknown;
    }
  | {
      /** 当前任务发生同契约的一次性回退。 */
      type: 'fallback';
      /** 流式 transport 回退信息。 */
      fallback: AiTaskStreamFallback;
    }
  | {
      /** 当前任务已完成，结果已经由 TaskSpec 解释。 */
      type: 'done';
      /** 当前任务的领域结果。 */
      result: TResult;
      /** 当前任务完成结果的完整公共终态；与 result 同一次交付。 */
      outcome: AiTaskDeliveredOutcome<TResult>;
    }
  | {
      /** 当前任务执行失败。 */
      type: 'error';
      /** 不携带业务字段的统一流错误。 */
      error: AiTaskStreamError;
      /** 当前任务的失败或可恢复 partial 终态；与 error 同一次交付。 */
      outcome: AiTaskOutcome<TResult>;
    };

/** 中文：公共流执行器内部使用的会话；终态由唯一 Delivery 完成后再发布。 */
export type AiTaskStreamExecutionSession<TResult = unknown> =
  AiTaskStreamSession & {
    /** 中文：用业务层补齐的领域结果完成一次终态 Presentation 发布。 */
    readonly finalizePresentation: AiTaskPresentationFinalizer;
  };

/** 中文：把流式 reasoning 增量合并成稳定累计值，兼容 Provider 返回累计值。 */
const appendReasoning = (
  /** 中文：当前请求已经累计的推理文本。 */
  current: string,
  /** 中文：Provider 本次返回的增量或累计推理文本。 */
  next: string | undefined
): string => {
  if (!next) {
    return current;
  }
  return next.startsWith(current) ? next : current + next;
};

/** 中文：把公共流式阶段观察到的 reasoning 补回最终原始结果，供所有 TaskSpec 共用。 */
const mergeObservedStreamReasoning = (
  /** 中文：Provider 在 done 事件中返回的原始结果。 */
  result: AiProviderTransportResult,
  /** 中文：公共传输层累计的 reasoning 文本。 */
  accumulatedReasoning: string
): AiProviderTransportResult => {
  const reasoning = result.reasoning || accumulatedReasoning;
  return reasoning ? { ...result, reasoning } : result;
};

/** 中文：为没有自带流诊断的 Provider 错误补上公共执行器已累计的安全快照。 */
const attachAccumulatedStreamDebug = (
  /** 中文：已经归一化、但可能缺少 streamDebug 的统一流错误。 */
  error: AiTaskStreamError,
  /** 中文：公共执行器从本次请求增量中累计的原始文本。 */
  accumulatedRawText: string,
  /** 中文：公共执行器从本次请求增量中累计的 reasoning 文本。 */
  accumulatedReasoning: string
): AiTaskStreamError => {
  if (
    error.streamDebug !== undefined ||
    (!accumulatedRawText && !accumulatedReasoning)
  ) {
    return error;
  }
  return {
    ...error,
    streamDebug: {
      accumulatedContent: accumulatedRawText,
      ...(accumulatedReasoning ? { reasoning: accumulatedReasoning } : {}),
      completion: { done: false },
    },
  };
};

/** 依赖共享 facade 启动一个已经绑定 TaskSpec 的流式任务。 */
export type StreamAiTaskWithDepsInput<
  TTaskInput,
  TPreparedInput extends AiQuestionInput,
  TResult,
> = {
  /** 当前任务使用的窗口依赖、取消能力和日志能力。 */
  deps: AiTaskExecutionDeps;
  /** 当前业务任务的 Prompt、Schema 和结果解释规则。 */
  spec: AiTaskSpec<
    TTaskInput,
    TPreparedInput,
    AiProviderTransportResult,
    TResult
  >;
  /** 当前任务的业务输入。 */
  input: TTaskInput;
  /** 从设置和 TaskSpec 合并后的资源策略。 */
  resourcePolicy?: AiRequestResourcePolicy;
  /** 中文：与预算一起冻结的正式能力选择。 */
  selectionSnapshot?: import('lib/ai/types').AiRequestSelectionSnapshot;
  /** 中文：公共终态通知需要的可选动作参数。 */
  notificationContext?: AiTaskUserFacingNotificationContext;
  /** 接收已完成任务投影后的流事件。 */
  onStreamEvent?: (event: UnifiedAiTaskStreamEvent<TResult>) => void;
  /** 观察合并资源策略后的实际请求输入。 */
  onPreparedInput?: (preparedInput: TPreparedInput) => void | Promise<void>;
  /** 将公共生命周期交给需要延迟提交保护的上层适配器。 */
  onLifecycle?: (lifecycle: AiTaskLifecycle) => void;
  /** 观察 Provider 原始结果，用于 debug 和遥测。 */
  onRawResult?: (result: AiProviderTransportResult) => void;
  /** 观察归一化前的任务解释错误，仅供内部诊断边界使用。 */
  onInterpretError?: (error: unknown) => void;
  /** 中文：接收公共页面交付统计，不参与任务结果处理。 */
  onStreamDeliveryStats?: (stats: AiStreamDeliveryStats) => void;
  /** 公共生命周期丢弃旧请求时通知交付层完成收口，不进入业务流事件。 */
  onDiscarded?: (outcome: AiTaskDiscardedOutcome) => void;
  /** 中文：由 Delivery 入口启用；让业务补齐后的结果成为唯一终态快照。 */
  deferPresentationTerminal?: boolean;
  /** 中文：在 Provider 可能同步回调前，把唯一终态发布器交给公共 Delivery。 */
  onPresentationFinalizer?: (finalizer: AiTaskPresentationFinalizer) => void;
};

/**
 * 启动统一任务流；Provider raw 事件在这里投影，最终结果在这里解释。
 */
export const streamAiTaskWithDeps = <
  TTaskInput,
  TPreparedInput extends AiQuestionInput,
  TResult,
>(
  /** 当前流式任务的完整执行参数。 */
  input: StreamAiTaskWithDepsInput<TTaskInput, TPreparedInput, TResult>
): AiTaskStreamExecutionSession<TResult> => {
  let preparedInput: TPreparedInput;
  try {
    preparedInput = prepareAiTaskRequest(input);
  } catch (error) {
    const preparationLifecycle = createAiTaskLifecycleForUnpreparedInput({
      spec: input.spec,
      deps: input.deps,
      rawInput: input.input,
    });
    const preparationScope = createAiTaskPresentationScope({
      deps: input.deps,
      spec: input.spec,
      lifecycle: preparationLifecycle,
    });
    const registry =
      input.deps.userFacingStateRegistry ?? getAiTaskUserFacingStateRegistry();
    registry.start(preparationScope);
    input.onLifecycle?.(preparationLifecycle);
    // 中文：Delivery 持有失败终态；业务 Handler 完成页面清理后再释放生命周期。
    if (input.deferPresentationTerminal) {
      throw annotateAiTaskFailure(error, 'task_schema');
    }
    publishAiTaskStreamPreflightFailure({
      deps: input.deps,
      spec: input.spec,
      lifecycle: preparationLifecycle,
      error,
      fallbackOrigin: 'task_contract',
      ...(input.notificationContext
        ? { notificationContext: input.notificationContext }
        : {}),
    });
    throw error;
  }
  const requestInput: AiQuestionInput = {
    ...preparedInput,
    ...((preparedInput.resourcePolicy ?? input.resourcePolicy)
      ? { resourcePolicy: preparedInput.resourcePolicy ?? input.resourcePolicy }
      : {}),
    ...(input.selectionSnapshot
      ? { selectionSnapshot: input.selectionSnapshot }
      : {}),
  };
  const report = requestInput.contextBudgetReport;
  if (
    report &&
    (report.removedShortTermTurns > 0 || report.removedLongTermBlocks > 0)
  ) {
    try {
      input.deps.onContextBudgetTrimmed?.(report);
    } catch {
      /* 通知失败不影响提问。 */
    }
  }
  const lifecycle = createAiTaskLifecycleFromPreparedInput({
    spec: input.spec as AiTaskSpec<unknown, TPreparedInput, unknown, unknown>,
    deps: input.deps,
    preparedInput,
  });
  /** 中文：保留本次请求的任务、作用域和 Provider 上下文，供终态交付复用。 */
  let requestContext = buildAiTaskRequestContext({
    spec: input.spec,
    preparedInput,
    lifecycle,
  });
  input.deps.userFacingStateRegistry?.start(
    createAiTaskPresentationScope({
      deps: input.deps,
      spec: input.spec,
      lifecycle,
    })
  );
  input.onLifecycle?.(lifecycle);
  const presentation = createAiTaskPresentationPublisher({
    deps: input.deps,
    spec: input.spec,
    lifecycle,
  });
  presentation.publish({ phase: 'requesting', rawText: '' });
  const presentationTerminalCoordinator =
    createAiTaskPresentationTerminalCoordinator({
      publisher: presentation,
      defer: input.deferPresentationTerminal === true,
      onFinalizer: input.onPresentationFinalizer,
    });
  void input.onPreparedInput?.(requestInput as TPreparedInput);

  let accumulatedRawText = '';
  let accumulatedReasoning = '';

  const deliveryScheduler = createAiStreamDeliveryScheduler({
    requestKey: lifecycle.scopeKey,
    policy: input.deps.getAiStreamPresentationPolicy?.() ?? {
      /** 中文：直接契约调用未提供设置时保持既有即时交付兼容性。 */
      enabled: false,
      /** 中文：兼容策略下的正文间隔占位值，实际不启用节流。 */
      contentBaseIntervalMs: 0,
      /** 中文：兼容策略下的 reasoning 间隔占位值，实际不启用节流。 */
      reasoningBaseIntervalMs: 0,
    },
    project: delta => projectAiTaskStreamDelta(input.spec, delta),
    onDelivery: projected => {
      if (!lifecycle.canReceiveStreamEvent()) {
        stopDeliveryScheduler();
        return;
      }
      presentation.publish({
        phase: 'streaming',
        rawText: accumulatedRawText,
        ...(accumulatedReasoning ? { reasoning: accumulatedReasoning } : {}),
        result: projected,
      });
      input.onStreamEvent?.({ type: 'text-delta', delta: projected });
    },
  });

  let deliveryStatsPublished = false;
  const publishDeliveryStats = (): void => {
    if (deliveryStatsPublished) return;
    deliveryStatsPublished = true;
    try {
      input.onStreamDeliveryStats?.(deliveryScheduler.getStats());
    } catch {
      // 中文：性能观测异常不得影响请求终态。
    }
  };

  const stopDeliveryScheduler = (): void => {
    deliveryScheduler.cancel();
    publishDeliveryStats();
  };

  const deliverDiscarded = (): boolean => {
    /** 当前请求被公共生命周期判定为失效的原因。 */
    const discardReason = lifecycle.discardReason();
    if (!discardReason) {
      return false;
    }
    stopDeliveryScheduler();
    if (!lifecycle.acceptDiscardedTerminal()) {
      return true;
    }
    presentationTerminalCoordinator.publish({
      phase: 'stopped',
      rawText: accumulatedRawText,
      ...(accumulatedReasoning ? { reasoning: accumulatedReasoning } : {}),
    });
    input.onDiscarded?.(createAiTaskDiscardedOutcome(lifecycle, discardReason));
    return true;
  };

  let streamSession: AiTaskStreamSession;
  try {
    streamSession = startAiTransportStream({
      deps: input.deps,
      input: requestInput,
      onEvent: event => {
        if (event.type === 'text-delta') {
          if (!lifecycle.canReceiveStreamEvent()) {
            stopDeliveryScheduler();
            return;
          }
          accumulatedRawText += event.delta.text;
          presentation.store?.setContextRawText(accumulatedRawText);
          accumulatedReasoning = appendReasoning(
            accumulatedReasoning,
            event.delta.reasoning
          );
          deliveryScheduler.append(event.delta);
          return;
        }
        if (event.type === 'fallback') {
          if (!lifecycle.canReceiveStreamEvent()) {
            return;
          }
          // 中文：fallback 是公共 transport 事实，交给统一统计而不是由具体任务推断。
          deliveryScheduler.markFallback();
          input.onStreamEvent?.(event);
          return;
        }
        if (event.type === 'error') {
          if (deliverDiscarded() || !lifecycle.canDeliverTerminal()) {
            stopDeliveryScheduler();
            return;
          }
          deliveryScheduler.flush();
          const streamError = attachAccumulatedStreamDebug(
            toAiTaskStreamError(event.error, 'provider_transport'),
            accumulatedRawText,
            accumulatedReasoning
          );
          requestContext = buildAiTaskRequestContext({
            spec: input.spec,
            preparedInput,
            lifecycle,
            source: streamError,
          });
          /** 公共流入口统一尝试一次结果契约恢复，业务层只消费 Outcome。 */
          const recoveredOutcome = tryRecoverAiTaskOutcome({
            spec: input.spec,
            input: extractAiTaskPartialRecoveryInput(streamError),
            terminalReason: resolveAiTaskTerminalReason(streamError),
            cause: streamError,
            requestContext,
          });
          if (!lifecycle.acceptTerminal()) {
            stopDeliveryScheduler();
            return;
          }
          stopDeliveryScheduler();
          presentationTerminalCoordinator.publish({
            phase:
              isAiTimeoutError(streamError) || isCancelledError(streamError)
                ? 'stopped'
                : 'failed',
            rawText: accumulatedRawText,
            ...(accumulatedReasoning
              ? { reasoning: accumulatedReasoning }
              : {}),
            ...(recoveredOutcome ? { result: recoveredOutcome.result } : {}),
          });
          input.onStreamEvent?.({
            type: 'error',
            error: streamError,
            outcome:
              recoveredOutcome ??
              createAiTaskFailedOutcome(streamError, requestContext),
          });
          return;
        }

        if (
          deliverDiscarded() ||
          !lifecycle.canCommit() ||
          !lifecycle.canDeliverTerminal()
        ) {
          stopDeliveryScheduler();
          return;
        }
        deliveryScheduler.flush();
        const resolvedRawResult = mergeObservedStreamReasoning(
          {
            ...event.result,
            rawText: event.result.rawText || accumulatedRawText,
          },
          accumulatedReasoning
        );
        input.onRawResult?.(resolvedRawResult);
        requestContext = buildAiTaskRequestContext({
          spec: input.spec,
          preparedInput,
          lifecycle,
          source: resolvedRawResult,
        });
        try {
          const outcome = resolveAiTaskCompletedOutcome({
            spec: input.spec,
            rawResult: resolvedRawResult,
            requestContext,
          });
          if (!lifecycle.acceptTerminal()) {
            stopDeliveryScheduler();
            return;
          }
          stopDeliveryScheduler();
          presentationTerminalCoordinator.publish({
            phase: outcome.status === 'partial' ? 'stopped' : 'completed',
            rawText: resolvedRawResult.rawText,
            ...(resolvedRawResult.reasoning
              ? {
                  reasoning: resolvedRawResult.reasoning,
                }
              : {}),
            result: outcome.result,
          });
          input.onStreamEvent?.({
            type: 'done',
            result: outcome.result,
            outcome,
          });
        } catch (error) {
          if (!lifecycle.acceptTerminal()) {
            stopDeliveryScheduler();
            return;
          }
          stopDeliveryScheduler();
          /** 中文：Provider 已发出 done 但 TaskSpec 解释失败时，仍从公共原文恢复有效 partial。 */
          const partialRawText =
            accumulatedRawText || resolvedRawResult.rawText;
          const recoveredOutcome = tryRecoverAiTaskOutcome({
            spec: input.spec,
            input:
              partialRawText || resolvedRawResult.reasoning
                ? {
                    rawText: partialRawText,
                    ...(resolvedRawResult.reasoning
                      ? {
                          reasoning: resolvedRawResult.reasoning,
                        }
                      : {}),
                  }
                : undefined,
            terminalReason: 'task_error',
            cause: error,
            requestContext,
          });
          presentationTerminalCoordinator.publish({
            phase: recoveredOutcome ? 'stopped' : 'failed',
            rawText: partialRawText,
            ...(resolvedRawResult.reasoning
              ? {
                  reasoning: resolvedRawResult.reasoning,
                }
              : {}),
            ...(recoveredOutcome ? { result: recoveredOutcome.result } : {}),
          });
          input.onInterpretError?.(error);
          const streamError = toAiTaskStreamError(error, 'task_interpret');
          input.onStreamEvent?.({
            type: 'error',
            error: streamError,
            outcome:
              recoveredOutcome ??
              createAiTaskFailedOutcome(streamError, requestContext),
          });
        }
      },
    });
  } catch (error) {
    stopDeliveryScheduler();
    presentationTerminalCoordinator.publish({
      phase: 'failed',
      rawText: accumulatedRawText,
      ...(accumulatedReasoning ? { reasoning: accumulatedReasoning } : {}),
    });
    if (input.deferPresentationTerminal) {
      throw annotateAiTaskFailure(error, 'provider_transport');
    }
    publishAiTaskStreamPreflightFailure({
      deps: input.deps,
      spec: input.spec,
      lifecycle,
      error,
      fallbackOrigin: 'provider',
    });
    presentationTerminalCoordinator.finalize();
    throw error;
  }

  return {
    cancelMode: streamSession.cancelMode,
    cancel: () => {
      streamSession.cancel();
      stopDeliveryScheduler();
    },
    unsubscribe: () => {
      streamSession.unsubscribe();
      stopDeliveryScheduler();
    },
    finalizePresentation: presentationTerminalCoordinator.finalize,
  };
};

/** 通过任务结果契约投影 Provider 原始文本增量。 */
const projectAiTaskStreamDelta = <
  TTaskInput,
  TPreparedInput,
  TRawResult,
  TResult,
>(
  /** 当前任务的结果处理规格。 */
  spec: AiTaskSpec<TTaskInput, TPreparedInput, TRawResult, TResult>,
  /** Provider 发出的原始文本增量。 */
  delta: AiRawResultDelta
): unknown | null | undefined =>
  spec.resultContract.projectStreamDelta?.(delta);
