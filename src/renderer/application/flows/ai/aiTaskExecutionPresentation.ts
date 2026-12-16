// AI 任务页面终态协调：只负责 Presentation 发布时机，不执行 Provider 或业务提交。

import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type { AiTaskExecutionDeps } from './aiRequestFlowTypes';
import type { AiTaskLifecycle } from './aiTaskLifecycle';
import type { AiTaskExecutionOutcome } from './aiTaskOutcome';
import type {
  AiTaskPresentationFinalizationUpdate,
  AiTaskPresentationFinalizer,
  AiTaskPresentationPublisher,
  AiTaskPresentationScope,
} from './aiTaskPresentationStore';
import { createAiTaskPresentationPublisher as createPresentationPublisher } from './aiTaskPresentationStore';
import type { AiTaskUserFacingNotificationContext } from './aiTaskUserFacingState';
import {
  getAiTaskUserFacingStateRegistry,
  publishAiTaskUserFacingFailure,
} from './aiTaskUserFacingState';

/** 中文：等待和流式任务都使用的页面终态更新结构。 */
type AiTaskPresentationTerminalUpdate<TResult> = Parameters<
  AiTaskPresentationPublisher<TResult>['publish']
>[0];

/** 中文：统一协调传输终态与业务 Delivery 终态，避免等待/流式各自实现。 */
export type AiTaskPresentationTerminalCoordinator<TResult> = {
  /** 中文：接收执行器产生的唯一传输终态；必要时先暂存。 */
  publish: (update: AiTaskPresentationTerminalUpdate<TResult>) => void;
  /** 中文：业务交付完成后发布暂存的页面终态。 */
  finalize: AiTaskPresentationFinalizer;
};

/**
 * 中文：创建等待型和流式任务共用的页面终态协调器。
 *
 * 传输层只提交一次终态快照；开启延迟时，页面必须等业务 Delivery 调用
 * finalize 后才进入 completed/stopped/failed，避免执行层和业务层双写。
 */
export const createAiTaskPresentationTerminalCoordinator = <TResult>(input: {
  /** 中文：当前请求绑定的页面快照发布器。 */
  publisher: AiTaskPresentationPublisher<TResult>;
  /** 中文：是否由业务 Delivery 延迟发布最终页面快照。 */
  defer: boolean;
  /** 中文：向业务 Delivery 暴露唯一的终态发布函数。 */
  onFinalizer?: (finalizer: AiTaskPresentationFinalizer) => void;
}): AiTaskPresentationTerminalCoordinator<TResult> => {
  let pendingTerminal: AiTaskPresentationTerminalUpdate<TResult> | undefined;
  let terminalSubmitted = false;
  let terminalFinalized = false;

  const publish = (
    /** 中文：执行层解析出的本次请求唯一传输终态。 */
    update: AiTaskPresentationTerminalUpdate<TResult>
  ): void => {
    if (terminalSubmitted) {
      return;
    }
    terminalSubmitted = true;
    if (input.defer) {
      pendingTerminal = update;
      return;
    }
    input.publisher.publish(update);
  };

  const finalize: AiTaskPresentationFinalizer = (
    /** 中文：业务层可补齐的最终领域展示结果；缺省沿用传输终态。 */
    update?: AiTaskPresentationFinalizationUpdate
  ): void => {
    if (terminalFinalized || !input.defer || !pendingTerminal) {
      return;
    }
    terminalFinalized = true;
    input.publisher.publish({
      ...pendingTerminal,
      ...(update?.rawText !== undefined ? { rawText: update.rawText } : {}),
      ...(update?.reasoning !== undefined
        ? { reasoning: update.reasoning }
        : {}),
      ...(update?.result !== undefined
        ? { result: update.result as TResult }
        : {}),
    });
  };

  input.onFinalizer?.(finalize);
  return { publish, finalize };
};

/** 中文：从公共生命周期和任务依赖创建一次请求独立的页面快照作用域。 */
export const createAiTaskPresentationScope = <TResult>(input: {
  /** 中文：当前请求的公共执行依赖。 */
  deps: AiTaskExecutionDeps;
  /** 中文：当前任务的 TaskSpec，只读取稳定任务类型。 */
  spec: Pick<AiTaskSpec<unknown, unknown, unknown, TResult>, 'taskType'>;
  /** 中文：当前请求已经创建的生命周期。 */
  lifecycle: AiTaskLifecycle;
}): AiTaskPresentationScope => ({
  ...(input.deps.sessionId !== undefined
    ? { sessionId: input.deps.sessionId }
    : {}),
  taskType: input.spec.taskType,
  ...(input.deps.presentationTarget !== undefined
    ? { target: input.deps.presentationTarget }
    : {}),
  ...(input.deps.cardId !== undefined ? { cardId: input.deps.cardId } : {}),
  requestId: String(input.lifecycle.requestId),
});

/** 中文：从公共生命周期和任务依赖创建一次请求独立的页面发布器。 */
export const createAiTaskPresentationPublisher = <TResult>(input: {
  /** 中文：当前请求的公共执行依赖。 */
  deps: AiTaskExecutionDeps;
  /** 中文：当前任务的 TaskSpec，只读取稳定任务类型。 */
  spec: Pick<AiTaskSpec<unknown, unknown, unknown, TResult>, 'taskType'>;
  /** 中文：当前请求已经创建的生命周期。 */
  lifecycle: AiTaskLifecycle;
}): AiTaskPresentationPublisher<TResult> =>
  createPresentationPublisher({
    registry: input.deps.presentationRegistry,
    scope: createAiTaskPresentationScope(input),
  });

/** 中文：从统一任务终态决定页面应显示的公共生命周期阶段。 */
export const resolveAiTaskPresentationPhase = (
  /** 中文：当前请求的统一任务终态。 */
  outcome: AiTaskExecutionOutcome<unknown>
): 'completed' | 'stopped' | 'failed' => {
  if (outcome.status === 'failed') {
    return 'failed';
  }
  if (outcome.status === 'discarded') {
    return 'stopped';
  }
  return outcome.terminalReason === 'completed' ? 'completed' : 'stopped';
};

/** 中文：结束没有 Provider Session 的流式准备/启动失败请求并释放生命周期。 */
export const publishAiTaskStreamPreflightFailure = <TResult>(input: {
  /** 中文：当前任务的公共执行依赖和用户终态注册表。 */
  deps: AiTaskExecutionDeps;
  /** 中文：当前任务的稳定 TaskSpec 类型。 */
  spec: Pick<AiTaskSpec<unknown, unknown, unknown, TResult>, 'taskType'>;
  /** 中文：已经为本次失败创建的请求生命周期。 */
  lifecycle: AiTaskLifecycle;
  /** 中文：准备或同步启动阶段捕获的原始错误。 */
  error: unknown;
  /** 中文：错误没有阶段标记时由当前公共边界确定的来源。 */
  fallbackOrigin: 'provider' | 'task_contract';
  /** 中文：公共终态通知需要的可选动作参数。 */
  notificationContext?: AiTaskUserFacingNotificationContext;
}): void => {
  const registry =
    input.deps.userFacingStateRegistry ?? getAiTaskUserFacingStateRegistry();
  const scope = createAiTaskPresentationScope({
    deps: input.deps,
    spec: input.spec,
    lifecycle: input.lifecycle,
  });
  if (input.lifecycle.discardReason()) {
    if (input.lifecycle.acceptDiscardedTerminal()) {
      registry.publish({
        scope,
        status: 'discarded',
        hasUsableResult: false,
        persistence: 'skipped',
        occurredAt: new Date().toISOString(),
      });
    }
  } else if (input.lifecycle.acceptTerminal()) {
    publishAiTaskUserFacingFailure({
      registry,
      scope,
      error: input.error,
      fallbackOrigin: input.fallbackOrigin,
      requestContext: {
        taskType: input.spec.taskType,
        scopeKey: input.lifecycle.scopeKey,
      },
      ...(input.notificationContext
        ? { notificationContext: input.notificationContext }
        : {}),
    });
  }
  input.lifecycle.release?.();
};
