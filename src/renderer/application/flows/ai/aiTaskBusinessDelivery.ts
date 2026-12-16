import type {
  AiTaskFailureOrigin,
  AiTaskRequestContext,
  AiTaskType,
  AiTokenTelemetrySnapshot,
} from 'lib/ai/types';
import type {
  AiTokenTelemetryLifecycle,
  AiTokenTelemetryUpdate,
} from 'preload/ai/request/aiTokenTelemetryStore';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { AiTaskUserFacingTerminalEvent } from './aiTaskUserFacingState';

import {
  type AiTaskDeliveryFinalizationControls,
  type AiTaskDeliveryUserFacingDependencies,
  completeAiTaskDeliveryWithControls,
  discardBusinessDeliveryWithControls,
} from './aiTaskDeliveryFinalization';
import type {
  AiTaskCommitOperation,
  AiTaskDeliveryCompletion,
  AiTaskDeliveryContext,
  AiTaskOutcome,
} from './aiTaskOutcome';
import type {
  AiTaskPresentationFinalizationUpdate,
  AiTaskPresentationFinalizer,
  AiTaskPresentationScope,
} from './aiTaskPresentationStore';

/**
 * 业务层接收统一 AI 结果后的唯一交付对象。
 *
 * 业务层只读取 outcome，并通过 complete 或 discard 完成本次交付收口；
 * 不再直接操作生命周期、提交资格或 completeCommit。
 */
export type AiTaskBusinessDelivery<TResult> = {
  /** 中文：已经通过公共终态闸门、允许交给业务层消费的任务结果。 */
  readonly outcome: AiTaskOutcome<TResult>;
  /** 中文：执行链确定的真实请求上下文，供统一终态错误继续关联。 */
  readonly requestContext?: Partial<AiTaskRequestContext>;
  /** 中文：TaskRunner 已知的任务、会话、目标和请求身份，供统一用户终态直接复用。 */
  readonly presentationScope?: AiTaskPresentationScope;
  /** 中文：成功、partial 或业务失败均通过此唯一正常交付入口收口。 */
  complete: (
    /** 中文：业务层提供的领域写入和结果恢复决定，不包含公共注册表。 */
    decision?: AiTaskBusinessCompletionDecision
  ) => Promise<AiTaskUserFacingTerminalEvent>;
  /** 中文：业务明确不提交时的唯一结束入口；发布静默 discarded 终态。 */
  discard: () => Promise<AiTaskUserFacingTerminalEvent | undefined>;
  /** 中文：最终提交完成后的诊断、日志或遥测回调；不得写业务数据。 */
  registerAfterCommit: (
    callback: (completion: AiTaskDeliveryCompletion) => void | Promise<void>
  ) => void;
  /** 中文：当前请求携带的持久化身份；供需要版本约束的 Repository 使用。 */
  readonly commitContext?: AiTaskCommitContext;
  /** 中文：当前请求最终收到的公共 Token 快照；没有可用快照时保持 undefined。 */
  readonly telemetry?: AiTaskBusinessTelemetry;
  /** 中文：出题任务最终请求中实际保留的上下文详情；其他任务可不提供。 */
  readonly contextUsage?: import(
    'lib/ai/taskSpecs/interviewContextUsage'
  ).InterviewContextUsage;
};

/** 业务层交给公共终态收口的最小决定，不暴露生命周期和通知实现。 */
export type AiTaskBusinessCompletionDecision = {
  /** 中文：可选的单次领域持久化操作；缺省表示无需写入业务数据。 */
  persist?: AiTaskCommitOperation;
  /** 中文：失败流中恢复出有效内容时，将最终交付标记为 partial。 */
  recoveredResultStatus?: 'partial';
  /** 中文：无有效结果时是否记录已经到达的错误或用量元数据。 */
  persistFailedOutcomeMetadata?: boolean;
  /** 中文：业务校验拒绝结果时提供错误和可靠的产生层级。 */
  failureOverride?: {
    /** 中文：业务校验或交付阶段捕获的原始错误。 */
    error: unknown;
    /** 中文：错误实际产生的架构层。 */
    origin: AiTaskFailureOrigin;
  };
  /** 中文：业务层补齐的最终展示结果；由公共 Delivery 交给唯一 Presentation 发布器。 */
  presentation?: AiTaskPresentationFinalizationUpdate<unknown>;
};

/**
 * 业务层消费的单请求 Token 结果旁路。
 *
 * Token 计算、Provider 用量合并和计费仍由 Preload 完成；业务层只接收最后一次
 * 公共更新，不得根据领域字段再次计算 Token。
 */
export type AiTaskBusinessTelemetry = {
  /** 中文：单次 AI 请求的稳定唯一键。 */
  readonly requestKey: string;
  /** 中文：用于区分并发会话的请求作用域。 */
  readonly scopeKey?: string;
  /** 中文：用于业务统计聚合的分组键。 */
  readonly groupId?: string;
  /** 中文：当前 TaskSpec 的稳定任务类型。 */
  readonly taskType?: AiTaskType;
  /** 中文：当前快照所属的公共请求生命周期。 */
  readonly lifecycle: AiTokenTelemetryLifecycle;
  /** 中文：Preload 计算并合并后的最终 Token 快照。 */
  readonly snapshot: AiTokenTelemetrySnapshot;
};

/** 业务层向工作流返回的结果与唯一用户终态；避免上层重新猜测提交是否成功。 */
export type AiTaskBusinessTerminalResult<TResult> = {
  /** 中文：已经由业务层映射、可继续展示的领域结果。 */
  readonly result: TResult;
  /** 中文：公共协调器为本次结果发布的唯一用户可见终态。 */
  readonly terminalEvent: AiTaskUserFacingTerminalEvent;
};

/** 中文：判断公共终态是否表示“结果可用但业务持久化失败”。 */
export const isUsableAiTaskPersistenceFailureEvent = (
  /** 中文：当前请求唯一的用户可见终态事件。 */
  event: AiTaskUserFacingTerminalEvent | undefined
): boolean =>
  event?.status === 'persistence_failed' && event.hasUsableResult === true;

/** 中文：识别带可用领域结果的统一“未保存”交付，避免业务层重复猜测终态。 */
export const isUsableAiTaskBusinessPersistenceFailure = <TResult>(
  /** 中文：业务层收到的任意候选值，需通过公共终态字段确认类型。 */
  value: unknown
): value is AiTaskBusinessTerminalResult<TResult> => {
  if (!value || typeof value !== 'object') return false;
  const terminalEvent = (value as { terminalEvent?: unknown }).terminalEvent;
  return (
    Boolean(terminalEvent) &&
    typeof terminalEvent === 'object' &&
    isUsableAiTaskPersistenceFailureEvent(
      terminalEvent as AiTaskUserFacingTerminalEvent
    )
  );
};

/** 中文：把 Preload 的单请求更新转换为业务交付旁路，不复制任何计算。 */
export const toAiTaskBusinessTelemetry = (
  /** 中文：Preload 发布的单请求 Token 更新。 */
  update: AiTokenTelemetryUpdate
): AiTaskBusinessTelemetry => ({
  requestKey: update.requestKey,
  ...(update.scopeKey !== undefined ? { scopeKey: update.scopeKey } : {}),
  ...(update.groupId !== undefined ? { groupId: update.groupId } : {}),
  ...(update.taskType !== undefined ? { taskType: update.taskType } : {}),
  lifecycle: update.lifecycle,
  snapshot: update.snapshot,
});

/** 创建业务交付对象时需要的统一结果和公共上下文。 */
export type CreateAiTaskBusinessDeliveryInput<TResult> = {
  /** 中文：已经由公共执行器确认可交付的任务终态。 */
  outcome: AiTaskOutcome<TResult>;
  /** 中文：Provider/执行层已确定的请求上下文；未知字段保持缺省。 */
  requestContext?: Partial<AiTaskRequestContext>;
  /** 中文：由公共执行器创建的一次性交付上下文。 */
  context: AiTaskDeliveryContext;
  /** 中文：请求进入 TaskRunner 时已经确定的页面与通知作用域。 */
  presentationScope?: AiTaskPresentationScope;
  /** 中文：本次请求最后一次公共 Token 更新；不存在时不向业务层伪造。 */
  telemetry?: AiTaskBusinessTelemetry;
  /** 中文：由公共执行器绑定的低频终态注册表、通知和时钟。 */
  userFacing?: AiTaskDeliveryUserFacingDependencies;
  /** 中文：公共流执行器暂存的终态发布回调；业务层不能直接访问 Store。 */
  presentationFinalizer?: AiTaskPresentationFinalizer;
};

/**
 * 将公共交付上下文包装成业务层唯一使用的结果交付对象。
 *
 * 这里不展开任何任务领域字段，也不执行业务持久化；只负责保证一次提交、
 * 一次放弃和一次 after-commit 收口。
 */
export const createAiTaskBusinessDelivery = <TResult>(
  /** 中文：当前任务的公共终态和一次性交付上下文。 */
  input: CreateAiTaskBusinessDeliveryInput<TResult>
): AiTaskBusinessDelivery<TResult> => {
  let state: 'open' | 'committing' | 'settled' = 'open';
  let commitPromise: Promise<boolean> | undefined;
  let completionPromise: Promise<AiTaskUserFacingTerminalEvent> | undefined;
  let afterCommitCompletion: AiTaskDeliveryCompletion | undefined;
  const afterCommitCallbacks: Array<
    (completion: AiTaskDeliveryCompletion) => void | Promise<void>
  > = [];

  const commit = (
    /** 中文：由公共终态实现调用的单次领域持久化操作。 */
    operation: AiTaskCommitOperation
  ): Promise<boolean> => {
    if (state !== 'open') {
      return Promise.resolve(false);
    }

    state = 'committing';
    commitPromise = input.context.runGuardedCommit(operation).finally(() => {
      state = 'settled';
    });
    return commitPromise;
  };

  const release = async (): Promise<void> => {
    if (state === 'committing') {
      await commitPromise;
      return;
    }
    if (state === 'settled') {
      return;
    }

    state = 'settled';
    await input.context.completeCommit(false);
  };

  /** 中文：仅在 Delivery 内部传给公共终态实现，业务层无法取得此对象。 */
  const controls: AiTaskDeliveryFinalizationControls = { commit, release };

  /** 中文：流式终态发布失败不能阻断持久化或取消收口。 */
  const finalizePresentation = (
    /** 中文：业务层补齐的最终页面字段；缺省沿用公共流快照。 */
    presentation?: AiTaskPresentationFinalizationUpdate<unknown>
  ): void => {
    try {
      input.presentationFinalizer?.(presentation);
    } catch {
      // 中文：Presentation 发布异常不应改变唯一业务终态。
    }
  };

  /** 中文：Debug/遥测异常不能反向改变唯一业务终态。 */
  const runAfterCommitCallback = (
    /** 中文：当前唯一终态对应的诊断回调。 */
    callback: (completion: AiTaskDeliveryCompletion) => void | Promise<void>,
    /** 中文：当前请求已经完成的公共终态。 */
    completion: AiTaskDeliveryCompletion
  ): Promise<void> => {
    try {
      return Promise.resolve(callback(completion)).catch(() => undefined);
    } catch {
      return Promise.resolve();
    }
  };

  /** 中文：终态先发布，再依次通知所有 after-commit 观察者。 */
  const notifyAfterCommit = async (
    /** 中文：公共注册表已经接受的唯一终态事件。 */
    terminalEvent: AiTaskUserFacingTerminalEvent
  ): Promise<void> => {
    const completion: AiTaskDeliveryCompletion = {
      committed: terminalEvent.persistence === 'succeeded',
      terminalEvent,
    };
    afterCommitCompletion = completion;
    const callbacks = afterCommitCallbacks.splice(0);
    for (const callback of callbacks) {
      await runAfterCommitCallback(callback, completion);
    }
  };

  /** 中文：注册回调只绑定 Delivery 自己的队列，避免底层上下文提前双通知。 */
  const registerAfterCommit = (
    /** 中文：最终终态之后执行的诊断、日志或遥测回调。 */
    callback: (completion: AiTaskDeliveryCompletion) => void | Promise<void>
  ): void => {
    if (afterCommitCompletion) {
      void runAfterCommitCallback(callback, afterCommitCompletion);
      return;
    }
    afterCommitCallbacks.push(callback);
  };

  const complete = (
    /** 中文：业务层提供的单次领域持久化和结果恢复决定。 */
    decision: AiTaskBusinessCompletionDecision = {}
  ): Promise<AiTaskUserFacingTerminalEvent> => {
    if (completionPromise) {
      return completionPromise;
    }
    const { presentation, ...finalizationDecision } = decision;
    completionPromise = completeAiTaskDeliveryWithControls({
      outcome: input.outcome,
      ...(input.requestContext ? { requestContext: input.requestContext } : {}),
      ...(input.presentationScope ? { scope: input.presentationScope } : {}),
      controls,
      userFacing: input.userFacing,
      ...finalizationDecision,
    }).then(async terminalEvent => {
      /** 中文：业务持久化和公共终态确定后，才发布唯一页面终态。 */
      finalizePresentation(presentation);
      await notifyAfterCommit(terminalEvent);
      return terminalEvent;
    });
    return completionPromise;
  };

  const discard = (): Promise<AiTaskUserFacingTerminalEvent | undefined> => {
    if (completionPromise) {
      return completionPromise;
    }
    completionPromise = discardBusinessDeliveryWithControls({
      scope: input.presentationScope,
      controls,
      userFacing: input.userFacing,
    }).then(async event => {
      if (!event) {
        throw new Error('ai_task_presentation_scope_missing');
      }
      /** 中文：丢弃终态完成后释放公共执行器暂存的页面终态。 */
      finalizePresentation();
      await notifyAfterCommit(event);
      return event;
    });
    return completionPromise;
  };

  return {
    outcome: input.outcome,
    ...(input.requestContext ? { requestContext: input.requestContext } : {}),
    ...(input.presentationScope
      ? { presentationScope: input.presentationScope }
      : {}),
    complete,
    discard,
    registerAfterCommit,
    ...(input.context.commitContext
      ? { commitContext: input.context.commitContext }
      : {}),
    ...(input.telemetry ? { telemetry: input.telemetry } : {}),
  };
};

/**
 * 读取业务交付中的领域结果；失败终态沿用统一执行器提供的原始错误。
 *
 * 该函数只做公共 Outcome 到领域结果的窄投影，不执行持久化、不转换失败原因。
 */
export const readAiTaskBusinessResult = <TResult>(
  /** 中文：已经通过公共终态闸门的业务交付对象。 */
  delivery: AiTaskBusinessDelivery<TResult>
): TResult => {
  if (delivery.outcome.status === 'failed') {
    throw delivery.outcome.error;
  }
  return delivery.outcome.result;
};

/**
 * 为业务层投影任务结果的附加元数据，同时复用原交付对象的提交状态。
 *
 * 该映射不创建新的生命周期、提交资格或 after-commit 队列，避免“视图包装”
 * 被误用成第二次业务交付。
 */
export const mapAiTaskBusinessDeliveryResult = <TSource, TResult>(
  /** 中文：原始业务交付对象，持有唯一提交门禁。 */
  delivery: AiTaskBusinessDelivery<TSource>,
  /** 中文：只负责把已解释领域结果投影为业务所需的结果视图。 */
  mapResult: (result: TSource) => TResult
): AiTaskBusinessDelivery<TResult> => ({
  ...delivery,
  outcome:
    delivery.outcome.status === 'failed'
      ? delivery.outcome
      : { ...delivery.outcome, result: mapResult(delivery.outcome.result) },
});
