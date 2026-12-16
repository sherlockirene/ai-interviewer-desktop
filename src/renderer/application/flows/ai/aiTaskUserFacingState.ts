import { buildAiTaskFailureEnvelope } from 'lib/ai/aiTaskFailure';
import type {
  AiTaskFailureEnvelope,
  AiTaskFailureOrigin,
  AiTaskRequestContext,
} from 'lib/ai/types';

import type { NotificationRetryContext } from 'renderer/application/domain/notification/types/notificationTypes';
import type { AiTaskPresentationScope } from './aiTaskPresentationStore';

/** 中文：公共终态通知可携带的动作参数；不包含消息中心或 UI 操作。 */
export type AiTaskUserFacingNotificationContext = {
  /** 中文：点击重试时还原原请求所需的稳定参数。 */
  retryContext?: NotificationRetryContext;
};

/** 页面、通知和状态栏共同消费的用户可见任务终态。 */
export type AiTaskUserFacingStatus =
  | 'completed'
  | 'partial'
  | 'cancelled'
  | 'failed'
  | 'persistence_failed'
  | 'discarded';

/** 业务写入在本次终态中的最终状态。 */
export type AiTaskPersistenceStatus =
  | 'not_required'
  | 'succeeded'
  | 'failed'
  | 'skipped';

/** 一次请求交给所有用户反馈消费者的唯一终态事件。 */
export type AiTaskUserFacingTerminalEvent = {
  /** 当前终态所属的完整任务和请求作用域。 */
  scope: AiTaskPresentationScope;
  /** 不包含任务领域字段的公共用户可见状态。 */
  status: AiTaskUserFacingStatus;
  /** true 表示业务页面可以保留 TaskSpec 已确认的有效结果。 */
  hasUsableResult: boolean;
  /** 本次结果是否要求并完成了业务持久化。 */
  persistence: AiTaskPersistenceStatus;
  /** 失败或部分完成时保留的公共错误来源和类别。 */
  failure?: AiTaskFailureEnvelope;
  /** 终态形成时间，只用于排序和状态栏聚合。 */
  occurredAt: string;
  /** 中文：公共通知桥接消费的可选动作参数，不承载通知执行函数。 */
  notificationContext?: AiTaskUserFacingNotificationContext;
};

/** 中文：公共入口在尚未创建 Delivery 时发布失败终态所需的参数。 */
export type PublishAiTaskUserFacingFailureInput = {
  /** 中文：本次请求使用的用户终态注册表；缺省使用 Renderer 公共单例。 */
  registry?: AiTaskUserFacingStateRegistry;
  /** 中文：完整请求作用域，用于隔离会话、任务、卡片和请求。 */
  scope: AiTaskPresentationScope;
  /** 中文：当前边界捕获到的原始错误，仅放入诊断信封。 */
  error: unknown;
  /** 中文：错误没有阶段标记时由调用边界提供的可靠错误来源。 */
  fallbackOrigin: AiTaskFailureOrigin;
  /** 中文：调用方已经确认的任务、Provider、模型和请求上下文。 */
  requestContext?: Partial<AiTaskRequestContext>;
  /** 中文：公共终态通知需要的可选动作参数。 */
  notificationContext?: AiTaskUserFacingNotificationContext;
  /** 中文：测试或宿主指定的终态时间。 */
  occurredAt?: string;
};

/** 请求已经进入公共 TaskRunner、尚未形成业务终态时的低频活动快照。 */
export type AiTaskUserFacingRunningEvent = {
  /** 中文：当前运行请求的完整任务作用域。 */
  scope: AiTaskPresentationScope;
  /** 中文：running 只表示任务活跃，不承载领域正文或错误。 */
  status: 'running';
  /** 中文：运行中尚未确认是否存在可交付结果。 */
  hasUsableResult: false;
  /** 中文：运行中尚未进入业务持久化。 */
  persistence: 'not_required';
  /** 中文：请求进入公共执行阶段的时间。 */
  occurredAt: string;
};

/** 状态栏聚合使用的活动或终态快照。 */
export type AiTaskUserFacingStateSnapshot =
  | AiTaskUserFacingRunningEvent
  | AiTaskUserFacingTerminalEvent;

/** 按请求作用域保存终态并向聚合消费者广播的注册表。 */
export type AiTaskUserFacingStateRegistry = {
  /** 中文：登记一次请求已经开始；同一请求不能重复开始。 */
  start: (scope: AiTaskPresentationScope, occurredAt?: string) => boolean;
  /** 同一请求只接受第一次终态；返回值表示本次是否成功发布。 */
  publish: (event: AiTaskUserFacingTerminalEvent) => boolean;
  /** 读取指定请求作用域已经发布的终态。 */
  get: (
    scope: AiTaskPresentationScope
  ) => AiTaskUserFacingStateSnapshot | undefined;
  /** 读取全部请求终态，供全局状态聚合器使用。 */
  getAll: () => AiTaskUserFacingStateSnapshot[];
  /** 订阅终态集合变化；解除订阅不影响真实 AI 请求。 */
  subscribe: (listener: () => void) => () => void;
  /** 中文：只订阅新发布的唯一终态，不接收 running 和 remove 变化。 */
  subscribeTerminal: (
    listener: (event: AiTaskUserFacingTerminalEvent) => void
  ) => () => void;
  /** 清理指定请求终态，供会话释放和有界聚合使用。 */
  remove: (scope: AiTaskPresentationScope) => void;
};

/** 中文：状态栏只需要有限历史，运行中请求不计入此容量。 */
export const AI_TASK_USER_FACING_HISTORY_LIMIT = 200;

/** 把完整请求作用域编码为稳定键，避免并行会话和任务互相覆盖。 */
const toTerminalScopeKey = (scope: AiTaskPresentationScope): string =>
  JSON.stringify([
    scope.sessionId ?? null,
    scope.taskType,
    scope.target ?? null,
    scope.cardId ?? null,
    scope.requestId,
  ]);

/** 创建只保存低频终态、不保存 AI 正文的公共状态注册表。 */
export const createAiTaskUserFacingStateRegistry =
  (): AiTaskUserFacingStateRegistry => {
    const events = new Map<string, AiTaskUserFacingStateSnapshot>();
    const listeners = new Set<() => void>();
    const terminalListeners = new Set<
      (event: AiTaskUserFacingTerminalEvent) => void
    >();
    let snapshot: AiTaskUserFacingStateSnapshot[] = [];
    const notify = (): void => {
      snapshot = [...events.values()];
      for (const listener of [...listeners]) listener();
    };
    return {
      start: (scope, occurredAt = new Date().toISOString()) => {
        const key = toTerminalScopeKey(scope);
        if (events.has(key)) return false;
        events.set(key, {
          scope,
          status: 'running',
          hasUsableResult: false,
          persistence: 'not_required',
          occurredAt,
        });
        notify();
        return true;
      },
      publish: event => {
        const key = toTerminalScopeKey(event.scope);
        const existing = events.get(key);
        if (existing && existing.status !== 'running') return false;
        events.set(key, event);
        const terminalEvents = [...events.entries()]
          .filter(([, snapshot]) => snapshot.status !== 'running')
          .sort(
            ([, left], [, right]) =>
              Date.parse(left.occurredAt) - Date.parse(right.occurredAt)
          );
        while (terminalEvents.length > AI_TASK_USER_FACING_HISTORY_LIMIT) {
          const oldest = terminalEvents.shift();
          if (oldest) events.delete(oldest[0]);
        }
        notify();
        for (const listener of [...terminalListeners]) listener(event);
        return true;
      },
      get: scope => events.get(toTerminalScopeKey(scope)),
      getAll: () => snapshot,
      subscribe: listener => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      subscribeTerminal: listener => {
        terminalListeners.add(listener);
        return () => terminalListeners.delete(listener);
      },
      remove: scope => {
        const removed = events.delete(toTerminalScopeKey(scope));
        if (!removed) return;
        notify();
      },
    };
  };

/** Renderer 全部 AI 任务共享的低频用户终态注册表。 */
const defaultAiTaskUserFacingStateRegistry =
  createAiTaskUserFacingStateRegistry();

/** 获取 Renderer 运行期唯一的用户终态注册表。 */
export const getAiTaskUserFacingStateRegistry =
  (): AiTaskUserFacingStateRegistry => defaultAiTaskUserFacingStateRegistry;

/**
 * 在尚未形成业务 Delivery 的公共入口发布一次失败终态。
 *
 * 该入口只处理公共生命周期，不解释任何任务领域字段，也不会重复覆盖已有终态。
 */
export const publishAiTaskUserFacingFailure = (
  /** 中文：准备阶段或同步启动阶段的公共失败终态参数。 */
  input: PublishAiTaskUserFacingFailureInput
): AiTaskUserFacingTerminalEvent | undefined => {
  const registry = input.registry ?? getAiTaskUserFacingStateRegistry();
  const failure = buildAiTaskFailureEnvelope({
    error: input.error,
    fallbackOrigin: input.fallbackOrigin,
    requestContext: input.requestContext,
  });
  const status: AiTaskUserFacingStatus =
    failure.category === 'cancelled'
      ? 'cancelled'
      : failure.category === 'superseded'
        ? 'discarded'
        : 'failed';
  const event: AiTaskUserFacingTerminalEvent = {
    scope: input.scope,
    status,
    hasUsableResult: false,
    persistence: 'not_required',
    ...(status !== 'discarded' ? { failure } : {}),
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    ...(input.notificationContext
      ? { notificationContext: input.notificationContext }
      : {}),
  };
  if (registry.publish(event)) return event;

  const existing = registry.get(input.scope);
  return existing?.status === 'running'
    ? undefined
    : (existing as AiTaskUserFacingTerminalEvent | undefined);
};
