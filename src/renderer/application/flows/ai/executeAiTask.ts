// 中文：等待型 AI 任务执行；只编排请求准备、传输和结果契约。

import { annotateAiTaskFailure } from 'lib/ai/aiTaskFailure';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type {
  AiProviderTransportResult,
  AiQuestionInput,
  AiRequestResourcePolicy,
  AiTaskRequestContext,
} from 'lib/ai/types';
import type { AiTaskExecutionDeps } from './aiRequestFlowTypes';
import {
  createAiTaskPresentationPublisher,
  createAiTaskPresentationScope,
  createAiTaskPresentationTerminalCoordinator,
  resolveAiTaskPresentationPhase,
} from './aiTaskExecutionPresentation';
import type { AiTaskPresentationTerminalCoordinator } from './aiTaskExecutionPresentation';
import type { AiTaskLifecycle } from './aiTaskLifecycle';
import {
  type AiTaskExecutionOutcome,
  createAiTaskDiscardedOutcome,
  createAiTaskFailedOutcome,
} from './aiTaskOutcome';
import type {
  AiTaskPresentationFinalizer,
  AiTaskPresentationPublisher,
} from './aiTaskPresentationStore';
import {
  buildAiTaskRequestContext,
  createAiTaskLifecycleFromPreparedInput,
  prepareAiTaskRequest,
} from './aiTaskRequestPreparation';
import {
  extractAiTaskPartialRecoveryInput,
  resolveAiTaskCompletedOutcome,
  resolveAiTaskTerminalReason,
  tryRecoverAiTaskOutcome,
} from './aiTaskResultResolver';
import { executeAiTransportWait } from './aiTaskTransport';

/** 统一执行器的公共参数；结果只通过 Outcome 交付。 */
export type ExecuteAiTaskInput<
  TTaskInput,
  TPreparedInput,
  TRawResult,
  TResult,
> = {
  /** 当前任务的 TaskSpec，负责请求组装和业务结果解释。 */
  spec: AiTaskSpec<TTaskInput, TPreparedInput, TRawResult, TResult>;
  /** 当前业务任务输入。 */
  input: TTaskInput;
  /** 已由公共策略解析器确定的任务资源策略。 */
  resourcePolicy?: AiRequestResourcePolicy;
  /** 中文：与预算在同一设置快照冻结的能力选择。 */
  selectionSnapshot?: import('lib/ai/types').AiRequestSelectionSnapshot;
  /** 观察任务组装后的输入，供 debug 记录实际发送的安全摘要。 */
  onPreparedInput?: (preparedInput: TPreparedInput) => void | Promise<void>;
  /** 在任务解释前观察 Provider 原始结果，供 debug 和遥测使用。 */
  onRawResult?: (rawResult: TRawResult) => void;
  /** 根据已组装请求创建公共生命周期；直接契约测试可以省略。 */
  createLifecycle?: (preparedInput: TPreparedInput) => AiTaskLifecycle;
  /** 将等待型和流式任务共用的生命周期交给业务交付边界。 */
  onLifecycle?: (lifecycle: AiTaskLifecycle) => void;
  /** 提交已经组装的等待型请求并返回 Provider 原始结果。 */
  execute: (preparedInput: TPreparedInput) => Promise<TRawResult>;
};

/**
 * 统一执行 compose -> transport -> resultContract.resolve，并保留完整 Outcome。
 */
export const executeAiTaskWithOutcome = async <
  TTaskInput,
  TPreparedInput,
  TRawResult,
  TResult,
>(
  /** 当前任务的公共执行参数。 */
  input: ExecuteAiTaskInput<TTaskInput, TPreparedInput, TRawResult, TResult>
): Promise<AiTaskExecutionOutcome<TResult>> => {
  let preparedInput: TPreparedInput;
  let lifecycle: AiTaskLifecycle | undefined;
  let requestContext: Partial<AiTaskRequestContext> | undefined;
  try {
    preparedInput = prepareAiTaskRequest(input);
    lifecycle = input.createLifecycle?.(preparedInput);
    requestContext = buildAiTaskRequestContext({
      spec: input.spec,
      preparedInput,
      lifecycle,
    });
    if (lifecycle) {
      input.onLifecycle?.(lifecycle);
    }
    await input.onPreparedInput?.(preparedInput);
  } catch (error) {
    return createAiTaskFailedOutcome(error, requestContext);
  }

  let rawResult: TRawResult;
  try {
    rawResult = await input.execute(preparedInput);
  } catch (error) {
    const discardReason = lifecycle?.discardReason();
    if (lifecycle && discardReason) {
      return createAiTaskDiscardedOutcome(lifecycle, discardReason);
    }
    const annotated = annotateAiTaskFailure(error, 'provider_transport');
    requestContext = buildAiTaskRequestContext({
      spec: input.spec,
      preparedInput,
      lifecycle,
      source: annotated,
    });
    const recovered = tryRecoverAiTaskOutcome({
      spec: input.spec,
      input: extractAiTaskPartialRecoveryInput(annotated),
      terminalReason: resolveAiTaskTerminalReason(annotated),
      cause: annotated,
      requestContext,
    });
    const outcome =
      recovered ?? createAiTaskFailedOutcome(annotated, requestContext);
    if (lifecycle && !lifecycle.acceptTerminal()) {
      const terminalDiscardReason = lifecycle.discardReason();
      if (terminalDiscardReason) {
        return createAiTaskDiscardedOutcome(lifecycle, terminalDiscardReason);
      }
    }
    return outcome;
  }
  const discardReason = lifecycle?.discardReason();
  if (lifecycle && discardReason) {
    return createAiTaskDiscardedOutcome(lifecycle, discardReason);
  }
  input.onRawResult?.(rawResult);
  requestContext = buildAiTaskRequestContext({
    spec: input.spec,
    preparedInput,
    lifecycle,
    source: rawResult,
  });
  try {
    const outcome = resolveAiTaskCompletedOutcome({
      spec: input.spec,
      rawResult,
      requestContext,
    });
    if (lifecycle && !lifecycle.acceptTerminal()) {
      const terminalDiscardReason = lifecycle.discardReason();
      if (terminalDiscardReason) {
        return createAiTaskDiscardedOutcome(lifecycle, terminalDiscardReason);
      }
    }
    return outcome;
  } catch (error) {
    if (lifecycle && !lifecycle.acceptTerminal()) {
      const terminalDiscardReason = lifecycle.discardReason();
      if (terminalDiscardReason) {
        return createAiTaskDiscardedOutcome(lifecycle, terminalDiscardReason);
      }
    }
    return createAiTaskFailedOutcome(error, requestContext);
  }
};

/** 依赖共享 facade 执行一个完整 AI 任务的参数。 */
export type ExecuteAiTaskWithDepsInput<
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
  /** 中文：输入准备前冻结的能力选择。 */
  selectionSnapshot?: import('lib/ai/types').AiRequestSelectionSnapshot;
  /** 观察合并资源策略后的实际请求输入。 */
  onPreparedInput?: (preparedInput: TPreparedInput) => void | Promise<void>;
  /** 将等待型任务的公共生命周期交给业务交付边界。 */
  onLifecycle?: (lifecycle: AiTaskLifecycle) => void;
  /** 接收未解析的 Provider transport 结果，用于安全 debug 或遥测。 */
  onRawResult?: (result: AiProviderTransportResult) => void;
  /** 中文：由公共 Delivery 内部启用，暂存等待型任务的页面终态。 */
  deferPresentationTerminal?: boolean;
  /** 中文：向公共 Delivery 交付唯一的等待型页面终态发布器。 */
  onPresentationFinalizer?: (finalizer: AiTaskPresentationFinalizer) => void;
};

/**
 * 通过统一 facade transport 执行任务并交付完整 Outcome。
 */
export const executeAiTaskWithDepsOutcome = async <
  TTaskInput,
  TPreparedInput extends AiQuestionInput,
  TResult,
>(
  /** 统一任务执行参数。 */
  input: ExecuteAiTaskWithDepsInput<TTaskInput, TPreparedInput, TResult>
): Promise<AiTaskExecutionOutcome<TResult>> => {
  let presentation: AiTaskPresentationPublisher<TResult> | undefined;
  let rawResult: AiProviderTransportResult | undefined;
  let presentationTerminalCoordinator:
    | AiTaskPresentationTerminalCoordinator<TResult>
    | undefined;
  const outcome = await executeAiTaskWithOutcome({
    spec: input.spec,
    input: input.input,
    resourcePolicy: input.resourcePolicy,
    selectionSnapshot: input.selectionSnapshot,
    onLifecycle: lifecycle => {
      input.deps.userFacingStateRegistry?.start(
        createAiTaskPresentationScope({
          deps: input.deps,
          spec: input.spec,
          lifecycle,
        })
      );
      presentation = createAiTaskPresentationPublisher({
        deps: input.deps,
        spec: input.spec,
        lifecycle,
      });
      presentation.publish({ phase: 'requesting', rawText: '' });
      presentationTerminalCoordinator =
        createAiTaskPresentationTerminalCoordinator({
          publisher: presentation,
          defer: input.deferPresentationTerminal === true,
          onFinalizer: input.onPresentationFinalizer,
        });
      input.onLifecycle?.(lifecycle);
    },
    onRawResult: result => {
      rawResult = result;
      input.onRawResult?.(result);
    },
    createLifecycle: preparedInput =>
      createAiTaskLifecycleFromPreparedInput({
        spec: input.spec as unknown as AiTaskSpec<
          unknown,
          TPreparedInput,
          unknown,
          unknown
        >,
        deps: input.deps,
        preparedInput,
      }),
    execute: async preparedInput => {
      const requestInput: AiQuestionInput = {
        ...preparedInput,
        ...((preparedInput.resourcePolicy ?? input.resourcePolicy)
          ? {
              resourcePolicy:
                preparedInput.resourcePolicy ?? input.resourcePolicy,
            }
          : {}),
        ...(input.selectionSnapshot
          ? { selectionSnapshot: input.selectionSnapshot }
          : {}),
      };
      await input.onPreparedInput?.(requestInput as TPreparedInput);
      const currentRawResult = await executeAiTransportWait({
        deps: input.deps,
        input: requestInput,
      });
      return currentRawResult;
    },
  });

  if (presentation && presentationTerminalCoordinator) {
    presentationTerminalCoordinator.publish({
      phase: resolveAiTaskPresentationPhase(
        outcome as AiTaskExecutionOutcome<unknown>
      ),
      rawText: rawResult?.rawText ?? '',
      ...(rawResult?.reasoning ? { reasoning: rawResult.reasoning } : {}),
      ...(outcome.status === 'complete' || outcome.status === 'partial'
        ? { result: outcome.result }
        : {}),
    });
  }
  return outcome;
};
