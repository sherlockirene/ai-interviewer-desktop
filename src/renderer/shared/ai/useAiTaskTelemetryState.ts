// 订阅所有文本 AI 任务的公共 token telemetry，供各业务页面选择性展示。

import type {
  AiTokenTelemetryFilter,
  AiTokenTelemetrySnapshot,
} from 'lib/ai/types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const isSameSnapshot = (
  /** 中文：当前渲染中的 telemetry 快照。 */
  current: AiTokenTelemetrySnapshot,
  /** 中文：Preload 推送的下一份 telemetry 快照。 */
  next: AiTokenTelemetrySnapshot
): boolean => {
  if (current === next) return true;
  if (!current || !next) return false;

  // 中文：只比较页面可见字段；原始 usage 诊断不参与页面更新判定。
  return (
    current.model === next.model &&
    current.providerSource === next.providerSource &&
    current.estimatedInputTokens === next.estimatedInputTokens &&
    current.estimatedOutputTokens === next.estimatedOutputTokens &&
    current.actualInputTokens === next.actualInputTokens &&
    current.actualOutputTokens === next.actualOutputTokens &&
    current.actualTextInputTokens === next.actualTextInputTokens &&
    current.actualImageInputTokens === next.actualImageInputTokens &&
    current.actualAudioInputTokens === next.actualAudioInputTokens &&
    current.actualVideoInputTokens === next.actualVideoInputTokens &&
    current.actualCachedInputTokens === next.actualCachedInputTokens &&
    current.source === next.source &&
    current.provider?.id === next.provider?.id &&
    current.provider?.displayName === next.provider?.displayName
  );
};

/** 中文：Renderer 最多每 200ms 消费一次高频 telemetry 更新。 */
const TOKEN_TELEMETRY_UPDATE_INTERVAL_MS = 200;

const scheduleTelemetryFlush = (
  /** 中文：到时间后提交最新 telemetry 快照的回调。 */
  callback: () => void
): (() => void) => {
  const timeoutId = setTimeout(callback, TOKEN_TELEMETRY_UPDATE_INTERVAL_MS);
  return () => clearTimeout(timeoutId);
};

const getFilterKey = (
  /** 中文：当前页面需要读取的请求、作用域或聚合过滤器。 */
  filter?: AiTokenTelemetryFilter | null
): string => {
  if (filter === null) {
    return '__disabled__';
  }
  if (!filter) {
    return '__all__';
  }
  return JSON.stringify([
    filter.requestKey ?? null,
    filter.scopeKey ?? null,
    filter.groupId ?? null,
    filter.taskType ?? null,
  ]);
};

const normalizeFilter = (
  /** 中文：需要传给 Preload 的稳定 telemetry 过滤器。 */
  filter?: AiTokenTelemetryFilter | null
): AiTokenTelemetryFilter | null | undefined => {
  if (filter === null || filter === undefined) {
    return filter;
  }
  return {
    ...(filter.requestKey ? { requestKey: filter.requestKey } : {}),
    ...(filter.scopeKey ? { scopeKey: filter.scopeKey } : {}),
    ...(filter.groupId ? { groupId: filter.groupId } : {}),
    ...(filter.taskType ? { taskType: filter.taskType } : {}),
  };
};

/**
 * 订阅公共 AI 任务 telemetry。
 *
 * `null` 表示页面暂时不订阅实时更新，但仍读取最近一次完成快照；
 * `undefined` 表示订阅所有任务，具体过滤由 Preload store 负责。
 */
export const useAiTaskTelemetryState = (
  /** 中文：当前页面的精确请求、会话作用域或聚合查询条件。 */
  filter?: AiTokenTelemetryFilter | null
): AiTokenTelemetrySnapshot => {
  const [snapshot, setSnapshot] = useState<AiTokenTelemetrySnapshot>(null);
  const pendingSnapshotRef = useRef<AiTokenTelemetrySnapshot>(null);
  const hasPendingSnapshotRef = useRef(false);
  const isSnapshotFlushScheduledRef = useRef(false);
  const cancelSnapshotFlushRef = useRef<(() => void) | null>(null);
  const filterKey = getFilterKey(filter);
  const stableFilter = useMemo(() => normalizeFilter(filter), [filterKey]);

  const flushPendingSnapshot = useCallback(() => {
    isSnapshotFlushScheduledRef.current = false;
    cancelSnapshotFlushRef.current = null;
    if (!hasPendingSnapshotRef.current) {
      return;
    }
    const nextSnapshot = pendingSnapshotRef.current;
    pendingSnapshotRef.current = null;
    hasPendingSnapshotRef.current = false;
    setSnapshot(current =>
      isSameSnapshot(current, nextSnapshot) ? current : nextSnapshot
    );
  }, []);

  const scheduleSnapshot = useCallback(
    (
      /** 中文：Preload 推送的最新快照；同一时间窗只保留最后一份。 */
      nextSnapshot: AiTokenTelemetrySnapshot
    ) => {
      pendingSnapshotRef.current = nextSnapshot;
      hasPendingSnapshotRef.current = true;
      if (isSnapshotFlushScheduledRef.current) {
        return;
      }
      isSnapshotFlushScheduledRef.current = true;
      cancelSnapshotFlushRef.current =
        scheduleTelemetryFlush(flushPendingSnapshot);
    },
    [flushPendingSnapshot]
  );

  useEffect(() => {
    const aiApi = typeof window === 'undefined' ? undefined : window.App?.ai;
    if (!aiApi) {
      return;
    }
    let active = true;

    // null 表示暂停实时订阅，但要读取最近完成值，避免页面清空最终用量。
    const filterToUse = stableFilter === null ? undefined : stableFilter;

    void aiApi.getTokenTelemetryState?.(filterToUse)?.then(nextSnapshot => {
      if (!active) {
        return;
      }
      setSnapshot(nextSnapshot ?? null);
    });

    if (stableFilter === null) {
      return () => {
        active = false;
      };
    }

    const unsubscribe =
      aiApi.onTokenTelemetryStateChange?.(nextSnapshot => {
        if (!active) {
          return;
        }
        scheduleSnapshot(nextSnapshot ?? null);
      }, filterToUse) ?? (() => undefined);
    return () => {
      active = false;
      cancelSnapshotFlushRef.current?.();
      cancelSnapshotFlushRef.current = null;
      isSnapshotFlushScheduledRef.current = false;
      pendingSnapshotRef.current = null;
      hasPendingSnapshotRef.current = false;
      unsubscribe();
    };
  }, [filterKey, scheduleSnapshot, stableFilter]);

  return snapshot;
};
