import { resolveAiTaskLabel } from './aiTaskTerminalNotification';
import type { AiTaskUserFacingStateSnapshot } from './aiTaskUserFacingState';

/** 全局状态栏可以显示的公共 AI 活动状态。 */
export type AiTaskUserFacingAggregateStatus =
  | 'idle'
  | 'running'
  | 'completed'
  | 'partial'
  | 'failed'
  | 'persistence_failed';

/** 状态栏从全部任务快照计算出的只读聚合结果。 */
export type AiTaskUserFacingStatusAggregate = {
  /** 中文：按用户处理优先级选出的公共状态。 */
  status: AiTaskUserFacingAggregateStatus;
  /** 中文：包含任务名称的短标签，不包含 AI 正文。 */
  label: string;
  /** 中文：当前同一最高优先级下的请求数量。 */
  taskCount: number;
  /** 中文：最高优先级中时间最新的任务快照。 */
  latest?: AiTaskUserFacingStateSnapshot;
};

/** 中文：终态只在短时间内占用全局状态栏，避免历史失败永久遮挡新任务。 */
export const AI_TASK_RECENT_STATUS_WINDOW_MS = 10_000;

const statusPriority: Record<AiTaskUserFacingAggregateStatus, number> = {
  idle: 0,
  completed: 1,
  partial: 2,
  running: 3,
  persistence_failed: 4,
  failed: 5,
};

const toAggregateStatus = (
  /** 中文：注册表中的运行态或终态。 */
  status: AiTaskUserFacingStateSnapshot['status']
): Exclude<AiTaskUserFacingAggregateStatus, 'idle'> | null => {
  if (status === 'cancelled' || status === 'discarded') return null;
  return status;
};

const resolveLabel = (
  /** 中文：当前最高优先级状态。 */
  status: Exclude<AiTaskUserFacingAggregateStatus, 'idle'>,
  /** 中文：同一最高优先级下的任务数量。 */
  taskCount: number,
  /** 中文：用于显示具体任务名称的最新快照。 */
  latest: AiTaskUserFacingStateSnapshot
): string => {
  if (status === 'running' && taskCount > 1) {
    return `${taskCount} 个 AI 任务生成中`;
  }
  const taskLabel = resolveAiTaskLabel(latest.scope.taskType);
  if (status === 'running') {
    return taskLabel.endsWith('生成') ? `${taskLabel}中` : `${taskLabel}生成中`;
  }
  if (status === 'completed') return `${taskLabel}已完成`;
  if (status === 'partial') return `${taskLabel}部分完成`;
  if (status === 'persistence_failed') return `${taskLabel}未保存`;
  return `${taskLabel}失败`;
};

/** 按固定优先级聚合并行 AI 任务；不读取或复制任何任务正文。 */
export const aggregateAiTaskUserFacingStatus = (
  /** 中文：公共注册表当前保存的全部任务活动快照。 */
  snapshots: readonly AiTaskUserFacingStateSnapshot[],
  /** 中文：可注入当前时间和最近终态窗口，便于稳定测试。 */
  options: {
    /** 中文：聚合计算使用的当前时间。 */
    now?: Date;
    /** 中文：完成或失败终态继续显示的毫秒数。 */
    recentWindowMs?: number;
  } = {}
): AiTaskUserFacingStatusAggregate => {
  const nowMs = (options.now ?? new Date()).getTime();
  const recentWindowMs =
    options.recentWindowMs ?? AI_TASK_RECENT_STATUS_WINDOW_MS;
  const candidates = snapshots.flatMap(snapshot => {
    const status = toAggregateStatus(snapshot.status);
    if (!status) return [];
    if (status !== 'running') {
      const occurredAtMs = Date.parse(snapshot.occurredAt);
      if (
        !Number.isFinite(occurredAtMs) ||
        nowMs - occurredAtMs > recentWindowMs
      ) {
        return [];
      }
    }
    return [{ snapshot, status }];
  });
  if (candidates.length === 0) {
    return { status: 'idle', label: 'AI Ready', taskCount: 0 };
  }
  const highestPriority = Math.max(
    ...candidates.map(candidate => statusPriority[candidate.status])
  );
  const highest = candidates.filter(
    candidate => statusPriority[candidate.status] === highestPriority
  );
  const latest = [...highest].sort(
    (left, right) =>
      Date.parse(right.snapshot.occurredAt) -
      Date.parse(left.snapshot.occurredAt)
  )[0];
  if (!latest) {
    return { status: 'idle', label: 'AI Ready', taskCount: 0 };
  }
  return {
    status: latest.status,
    label: resolveLabel(latest.status, highest.length, latest.snapshot),
    taskCount: highest.length,
    latest: latest.snapshot,
  };
};
