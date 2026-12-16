import type { AiRawResultDelta } from '../types';
import { createAdaptiveThrottle } from './adaptiveThrottle';

/** 公共页面流式交付策略；不包含任何具体任务字段。 */
export type AiStreamPresentationPolicy = {
  /** 中文：是否启用页面中间快照节流。 */
  enabled: boolean;
  /** 中文：正文快照的基础交付间隔，单位为毫秒。 */
  contentBaseIntervalMs: number;
  /** 中文：reasoning 快照的基础交付间隔，单位为毫秒。 */
  reasoningBaseIntervalMs: number;
};

/** 公共页面交付调度器的创建参数。 */
export type AiStreamDeliverySchedulerInput<TSnapshot> = {
  /** 中文：当前请求的稳定标识，用于关联调试和交付统计。 */
  requestKey: string;
  /** 中文：当前请求在开始时解析出的页面交付策略。 */
  policy: AiStreamPresentationPolicy;
  /** 中文：将合并后的原始增量投影为任务可展示快照。 */
  project: (delta: AiRawResultDelta) => TSnapshot | null | undefined;
  /** 中文：向当前任务业务状态交付一个可展示快照。 */
  onDelivery: (snapshot: TSnapshot) => void;
};

/** 公共页面交付调度器的可观测计数。 */
export type AiStreamDeliveryStats = {
  /** 中文：当前页面交付统计所属请求的稳定键。 */
  requestKey: string;
  /** 中文：Provider 原始增量事件数量。 */
  rawDeltaCount: number;
  /** 中文：实际投影并交给页面的快照数量。 */
  deliveredSnapshotCount: number;
  /** 中文：首次页面快照交付相对调度器创建时的延迟，单位为毫秒。 */
  firstDeliveryLatencyMs?: number;
  /** 中文：最后一次收到 Provider 原始增量的绝对时间，单位为毫秒。 */
  lastDeltaAt?: number;
  /** 中文：本次流式 transport 是否发生过一次性 fallback。 */
  fallbackOccurred?: boolean;
};

/** 单个请求独立拥有的公共页面交付调度器。 */
export type AiStreamDeliveryScheduler<TSnapshot> = {
  /** 中文：追加一次原始增量；高频调用只合并，不直接触发页面投影。 */
  append: (delta: AiRawResultDelta) => void;
  /** 中文：在请求终态前交付剩余的最后一个有效批次。 */
  flush: () => void;
  /** 中文：取消定时器并丢弃未交付快照，阻止迟到事件写入页面。 */
  cancel: () => void;
  /** 中文：记录一次 transport fallback；只记录事实，不触发页面刷新。 */
  markFallback: () => void;
  /** 中文：读取原始增量与页面交付的分离统计。 */
  getStats: () => AiStreamDeliveryStats;
};

const hasDeltaPayload = (delta: AiRawResultDelta): boolean =>
  delta.text.length > 0 || Boolean(delta.reasoning);

/**
 * 创建公共页面流式交付调度器。
 *
 * Provider 只负责产生原始 transport 增量；TaskSpec 只负责投影，页面刷新
 * 频率由这个请求级调度器统一控制，避免 Provider 和业务层各自节流。
 */
export const createAiStreamDeliveryScheduler = <TSnapshot>(
  /** 中文：当前请求的页面交付策略、投影器和交付回调。 */
  input: AiStreamDeliverySchedulerInput<TSnapshot>
): AiStreamDeliveryScheduler<TSnapshot> => {
  const throttle = createAdaptiveThrottle(
    input.policy.contentBaseIntervalMs,
    input.policy.reasoningBaseIntervalMs
  );
  let cancelled = false;
  let pendingTimeout: ReturnType<typeof setTimeout> | null = null;
  let rawDeltaCount = 0;
  let deliveredSnapshotCount = 0;
  let hasDeliveredSnapshot = false;
  /** 中文：请求开始到首次有效页面快照交付的延迟；只测量一次。 */
  const schedulerStartedAt = performance.now();
  let firstDeliveryLatencyMs: number | undefined;
  /** 中文：最近一次收到原始增量的绝对时间；不因页面节流而改变语义。 */
  let lastDeltaAt: number | undefined;
  /** 中文：本次请求是否收到过 transport fallback 事实。 */
  let fallbackOccurred = false;

  const clearPendingTimeout = (): void => {
    if (pendingTimeout === null) return;
    clearTimeout(pendingTimeout);
    pendingTimeout = null;
  };

  const deliver = (delta: AiRawResultDelta): boolean => {
    if (!hasDeltaPayload(delta)) return false;
    const snapshot = input.project(delta);
    if (snapshot === null || snapshot === undefined) return false;
    deliveredSnapshotCount += 1;
    hasDeliveredSnapshot = true;
    if (firstDeliveryLatencyMs === undefined) {
      firstDeliveryLatencyMs = Math.max(
        0,
        performance.now() - schedulerStartedAt
      );
    }
    input.onDelivery(snapshot);
    return true;
  };

  const deliverAccumulated = (): void => {
    const accumulated = throttle.getAccumulated();
    const delta: AiRawResultDelta = {
      text: accumulated.content ?? '',
      ...(accumulated.reasoning ? { reasoning: accumulated.reasoning } : {}),
    };
    throttle.clearAccumulated();
    if (hasDeltaPayload(delta)) {
      if (deliver(delta)) {
        throttle.markEmitted(performance.now());
      }
    }
  };

  const scheduleAccumulated = (now: number): void => {
    if (cancelled || pendingTimeout !== null) return;
    const nextInterval = throttle.calculateNextInterval(now);
    const delay = Math.max(
      0,
      nextInterval - (now - throttle.getLastEmitTime())
    );
    pendingTimeout = setTimeout(() => {
      pendingTimeout = null;
      deliverAccumulated();
    }, delay);
  };

  const append = (delta: AiRawResultDelta): void => {
    if (cancelled) return;
    rawDeltaCount += 1;
    lastDeltaAt = Date.now();

    if (!input.policy.enabled) {
      deliver(delta);
      return;
    }

    const { immediate } = throttle.accumulate({
      content: delta.text,
      reasoning: delta.reasoning,
    });
    if (immediate) {
      clearPendingTimeout();
      deliverAccumulated();
      if (deliver(delta)) {
        throttle.markEmitted(performance.now());
      }
      return;
    }

    const now = performance.now();
    if (!hasDeliveredSnapshot || throttle.checkEmit(now)) {
      clearPendingTimeout();
      deliverAccumulated();
      return;
    }
    scheduleAccumulated(now);
  };

  return {
    append,
    flush: () => {
      if (cancelled) return;
      clearPendingTimeout();
      deliverAccumulated();
    },
    cancel: () => {
      if (cancelled) return;
      cancelled = true;
      clearPendingTimeout();
      throttle.clearAccumulated();
    },
    markFallback: () => {
      if (cancelled) return;
      fallbackOccurred = true;
    },
    getStats: () => ({
      requestKey: input.requestKey,
      rawDeltaCount,
      deliveredSnapshotCount,
      ...(firstDeliveryLatencyMs !== undefined
        ? { firstDeliveryLatencyMs }
        : {}),
      ...(lastDeltaAt !== undefined ? { lastDeltaAt } : {}),
      ...(fallbackOccurred ? { fallbackOccurred: true } : {}),
    }),
  };
};
