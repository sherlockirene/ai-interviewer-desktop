import {
  annotateAiTaskDeliveryFailure,
  buildAiTaskFailureEnvelope,
} from 'lib/ai/aiTaskFailure';
import type { AiTaskFailureOrigin, AiTaskRequestContext } from 'lib/ai/types';
import type { AiTaskCommitOperation, AiTaskOutcome } from './aiTaskOutcome';
import type { AiTaskPresentationScope } from './aiTaskPresentationStore';
import type {
  AiTaskUserFacingNotificationContext,
  AiTaskUserFacingStateRegistry,
  AiTaskUserFacingStatus,
  AiTaskUserFacingTerminalEvent,
} from './aiTaskUserFacingState';
import { getAiTaskUserFacingStateRegistry } from './aiTaskUserFacingState';

/** 中文：Delivery 内部使用的提交和释放控制，不暴露给业务 Handler。 */
export type AiTaskDeliveryFinalizationControls = {
  /** 中文：在当前请求生命周期门禁内执行一次业务持久化。 */
  commit: (operation: AiTaskCommitOperation) => Promise<boolean>;
  /** 中文：释放本次请求的提交资格，不发布用户终态。 */
  release: () => Promise<void>;
};

/** 中文：一次 Delivery 创建后固定绑定的低频用户反馈依赖。 */
export type AiTaskDeliveryUserFacingDependencies = {
  /** 中文：发布状态栏和消息中心消费的唯一终态事件。 */
  registry?: AiTaskUserFacingStateRegistry;
  /** 中文：终态通知所需的请求级动作参数；不包含通知执行函数。 */
  notificationContext?: AiTaskUserFacingNotificationContext;
  /** 中文：测试或宿主提供的终态时间来源。 */
  now?: () => Date;
};

/** 中文：按错误类别映射公共用户终态状态。 */
const statusFromFailure = (
  /** 中文：已经归一化的错误类别。 */
  category: string
): AiTaskUserFacingStatus => {
  if (category === 'cancelled') return 'cancelled';
  if (category === 'superseded') return 'discarded';
  return 'failed';
};

/** 中文：发布一次允许被状态栏、消息中心和页面共同消费的终态。 */
const publishTerminal = (input: {
  /** 中文：本次终态所属的完整请求作用域。 */
  scope: AiTaskPresentationScope;
  /** 中文：已经构造完成的用户终态。 */
  event: AiTaskUserFacingTerminalEvent;
  /** 中文：发布终态的低频状态注册表。 */
  registry: AiTaskUserFacingStateRegistry;
  /** 中文：终态通知所需的请求级动作参数。 */
  notificationContext?: AiTaskUserFacingNotificationContext;
}): AiTaskUserFacingTerminalEvent => {
  const event = input.notificationContext
    ? { ...input.event, notificationContext: input.notificationContext }
    : input.event;
  input.registry.publish(event);
  return event;
};

/** 中文：完成一次业务 Delivery 的公共终态收口；不展开任何任务领域字段。 */
export const completeAiTaskDeliveryWithControls = async <TResult>(input: {
  /** 中文：TaskSpec 已确认的任务结果。 */
  outcome: AiTaskOutcome<TResult>;
  /** 中文：由请求启动时固定的任务、会话、卡片和请求作用域。 */
  scope?: AiTaskPresentationScope;
  /** 中文：Provider 或执行层已确定的请求上下文。 */
  requestContext?: Partial<AiTaskRequestContext>;
  /** 中文：当前 Delivery 内部的提交和释放控制。 */
  controls: AiTaskDeliveryFinalizationControls;
  /** 中文：低频状态注册表和请求级终态观察器。 */
  userFacing?: AiTaskDeliveryUserFacingDependencies;
  /** 中文：业务层提供的单次领域持久化操作。 */
  persist?: AiTaskCommitOperation;
  /** 中文：失败传输中恢复出有效结果时标记为 partial。 */
  recoveredResultStatus?: 'partial';
  /** 中文：无有效结果时是否保存已到达的用量等错误元数据。 */
  persistFailedOutcomeMetadata?: boolean;
  /** 中文：业务校验拒绝已解释结果时覆盖错误及其来源。 */
  failureOverride?: {
    /** 中文：业务校验或交付阶段的原始错误。 */
    error: unknown;
    /** 中文：错误实际产生的架构层级。 */
    origin: AiTaskFailureOrigin;
  };
}): Promise<AiTaskUserFacingTerminalEvent> => {
  const occurredAt = (input.userFacing?.now?.() ?? new Date()).toISOString();
  const outcome = input.outcome;
  const requestContext = input.requestContext ?? outcome.requestContext;
  const scope = input.scope;
  if (!scope) {
    throw new Error('ai_task_presentation_scope_missing');
  }
  const registry =
    input.userFacing?.registry ?? getAiTaskUserFacingStateRegistry();
  const publish = (event: AiTaskUserFacingTerminalEvent) =>
    publishTerminal({
      scope,
      event,
      registry,
      notificationContext: input.userFacing?.notificationContext,
    });
  const hasRecoveredPartial =
    outcome.status === 'failed' && input.recoveredResultStatus === 'partial';
  const hasTerminalFailure =
    outcome.status === 'failed' || input.failureOverride !== undefined;

  if (hasTerminalFailure && !hasRecoveredPartial) {
    const failure = buildAiTaskFailureEnvelope({
      error:
        input.failureOverride?.error ??
        (outcome.status === 'failed' ? outcome.error : undefined),
      fallbackOrigin: input.failureOverride?.origin ?? 'provider',
      requestContext,
    });
    let persistence: AiTaskUserFacingTerminalEvent['persistence'] =
      'not_required';
    let persistenceFailure:
      | ReturnType<typeof buildAiTaskFailureEnvelope>
      | undefined;
    if (input.persist && input.persistFailedOutcomeMetadata) {
      let operationStarted = false;
      try {
        const committed = await input.controls.commit(async () => {
          operationStarted = true;
          return (await input.persist?.()) === true;
        });
        if (!committed && !operationStarted) {
          return publish({
            scope,
            status: 'discarded',
            hasUsableResult: false,
            persistence: 'skipped',
            occurredAt,
          });
        }
        persistence = committed ? 'succeeded' : 'failed';
        if (!committed) {
          persistenceFailure = buildAiTaskFailureEnvelope({
            error: new Error('ai_task_persistence_returned_false'),
            fallbackOrigin: 'persistence',
            requestContext,
          });
        }
      } catch (error) {
        persistence = 'failed';
        persistenceFailure = buildAiTaskFailureEnvelope({
          error,
          fallbackOrigin: 'persistence',
          requestContext,
        });
      }
    } else {
      await input.controls.release();
    }
    return publish({
      scope,
      status: statusFromFailure((persistenceFailure ?? failure).category),
      hasUsableResult: false,
      persistence,
      failure: persistenceFailure ?? failure,
      occurredAt,
    });
  }

  const baseStatus: AiTaskUserFacingStatus =
    outcome.status === 'partial' || hasRecoveredPartial
      ? 'partial'
      : 'completed';
  const causeFailure =
    outcome.status === 'failed'
      ? buildAiTaskFailureEnvelope({
          error: outcome.error,
          fallbackOrigin: 'provider',
          requestContext,
        })
      : outcome.cause !== undefined
        ? buildAiTaskFailureEnvelope({
            error: outcome.cause,
            fallbackOrigin:
              outcome.terminalReason === 'timeout' ||
              outcome.terminalReason === 'cancelled'
                ? 'lifecycle'
                : 'provider',
            requestContext,
          })
        : undefined;

  if (!input.persist) {
    await input.controls.release();
    return publish({
      scope,
      status: baseStatus,
      hasUsableResult: true,
      persistence: 'not_required',
      ...(causeFailure ? { failure: causeFailure } : {}),
      occurredAt,
    });
  }

  let operationStarted = false;
  try {
    const committed = await input.controls.commit(async () => {
      operationStarted = true;
      return (await input.persist?.()) === true;
    });
    if (!committed) {
      return publish(
        operationStarted
          ? {
              scope,
              status: 'persistence_failed',
              hasUsableResult: true,
              persistence: 'failed',
              failure: buildAiTaskFailureEnvelope({
                error: annotateAiTaskDeliveryFailure(
                  new Error('AI task persistence returned false'),
                  'persistence'
                ),
                fallbackOrigin: 'persistence',
                requestContext,
              }),
              occurredAt,
            }
          : {
              scope,
              status: 'discarded',
              hasUsableResult: false,
              persistence: 'skipped',
              occurredAt,
            }
      );
    }
    return publish({
      scope,
      status: baseStatus,
      hasUsableResult: true,
      persistence: 'succeeded',
      ...(causeFailure ? { failure: causeFailure } : {}),
      occurredAt,
    });
  } catch (error) {
    return publish({
      scope,
      status: 'persistence_failed',
      hasUsableResult: true,
      persistence: 'failed',
      failure: buildAiTaskFailureEnvelope({
        error: annotateAiTaskDeliveryFailure(error, 'persistence'),
        fallbackOrigin: 'persistence',
        requestContext,
      }),
      occurredAt,
    });
  }
};

/** 中文：为明确放弃的请求发布静默 discarded 终态；不触发任务通知。 */
export const discardBusinessDeliveryWithControls = async (input: {
  /** 中文：当前请求的页面与通知作用域。 */
  scope?: AiTaskPresentationScope;
  /** 中文：本次 Delivery 内部的释放控制。 */
  controls: AiTaskDeliveryFinalizationControls;
  /** 中文：低频终态注册表；缺省使用窗口公共单例。 */
  userFacing?: Pick<AiTaskDeliveryUserFacingDependencies, 'registry' | 'now'>;
}): Promise<AiTaskUserFacingTerminalEvent | undefined> => {
  await input.controls.release();
  if (!input.scope) return undefined;
  const event: AiTaskUserFacingTerminalEvent = {
    scope: input.scope,
    status: 'discarded',
    hasUsableResult: false,
    persistence: 'skipped',
    occurredAt: (input.userFacing?.now?.() ?? new Date()).toISOString(),
  };
  (input.userFacing?.registry ?? getAiTaskUserFacingStateRegistry()).publish(
    event
  );
  return event;
};
