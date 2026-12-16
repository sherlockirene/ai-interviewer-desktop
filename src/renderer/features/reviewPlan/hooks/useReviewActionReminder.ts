// 根据总览入口、草稿和到期队列生成去重后的单一行动提醒。
import * as React from 'react';
import type { ReviewEntrySegment } from '../model/reviewActionDescriptor';
import type { ReviewActionReminderKind } from '../ui/overview/ReviewActionReminderDialog';

/** 提醒状态计算参数。 */
export interface UseReviewActionReminderInput {
  /** 当前计划标识。 */
  planId?: string;
  /** 当前是否处于专注复习页面。 */
  isPracticing: boolean;
  /** 是否有更高优先级的全局阻塞弹框。 */
  isBlocked: boolean;
  /** 最近未完成草稿标识。 */
  resumableAttemptId?: string;
  /** 持久化活动会话标识；即使没有当前草稿也必须能恢复。 */
  resumableSessionId?: string;
  /** 当前可恢复会话的模式，用于区分普通复习与模拟考试。 */
  resumablePracticeMode?:
    | 'scheduled'
    | 'reinforcement'
    | 'consolidation'
    | 'exam';
  /** 活动会话所属的执行批次。 */
  resumableSessionSegment?: ReviewEntrySegment;
  /** 当前按稳定 rank 排列的可练卡片标识。 */
  readyCardIds: string[];
  /** 当前可练卡片属于建议今日批次还是提前批次。 */
  readySegment?: ReviewEntrySegment;
  /** 当前训练路径的单一行动；考试不应被提醒为普通复习。 */
  trainingAction?: 'exam';
}

/** 当前需要展示的提醒及其去重标识。 */
export interface ReviewActionReminderState {
  /** 恢复草稿、首次可练或新卡到期。 */
  kind: ReviewActionReminderKind;
  /** 本次提醒的稳定去重标识。 */
  key: string;
  /** 当前可恢复会话的模式。 */
  resumablePracticeMode?:
    | 'scheduled'
    | 'reinforcement'
    | 'consolidation'
    | 'exam';
  /** 当前恢复会话所属的执行批次。 */
  resumableSessionSegment?: ReviewEntrySegment;
  /** 当前提醒队列所属的执行批次。 */
  readySegment?: ReviewEntrySegment;
  /** 当前提醒对应的训练行动。 */
  trainingAction?: 'exam';
}

/** 总览每次进入时提醒一次；普通刷新不重复，新到期集合可再次提醒。 */
export const useReviewActionReminder = ({
  planId,
  isPracticing,
  isBlocked,
  resumableAttemptId,
  resumableSessionId,
  resumablePracticeMode,
  resumableSessionSegment,
  readyCardIds,
  readySegment,
  trainingAction,
}: UseReviewActionReminderInput) => {
  const [reminder, setReminder] = React.useState<ReviewActionReminderState>();
  const seenKeysRef = React.useRef(new Set<string>());
  const previousReadyIdsRef = React.useRef<string[]>([]);
  const previousPracticingRef = React.useRef(isPracticing);
  const initializedPlanIdRef = React.useRef<string | undefined>(undefined);

  React.useEffect(() => {
    if (previousPracticingRef.current && !isPracticing) {
      seenKeysRef.current.clear();
      previousReadyIdsRef.current = [];
      initializedPlanIdRef.current = undefined;
    }
    previousPracticingRef.current = isPracticing;
  }, [isPracticing]);

  const readySignature = readyCardIds.join(',');
  React.useEffect(() => {
    if (!planId || isPracticing || isBlocked) {
      setReminder(undefined);
      return;
    }
    const isInitialized = initializedPlanIdRef.current === planId;
    if (!isInitialized) {
      initializedPlanIdRef.current = planId;
      previousReadyIdsRef.current = [];
    }
    const previousReadyIds = previousReadyIdsRef.current;
    const hasNewlyReadyCard = readyCardIds.some(
      cardId => !previousReadyIds.includes(cardId)
    );
    previousReadyIdsRef.current = readyCardIds;
    const hasResumableSession = Boolean(
      resumableSessionId || resumableAttemptId
    );
    const kind: ReviewActionReminderKind | undefined = hasResumableSession
      ? 'resume'
      : readyCardIds.length === 0
        ? undefined
        : trainingAction === 'exam'
          ? 'ready'
          : isInitialized && hasNewlyReadyCard
            ? 'new_due'
            : 'ready';
    if (!kind) {
      setReminder(undefined);
      return;
    }
    const key =
      kind === 'resume'
        ? `${planId}:resume:${resumableSessionId ?? resumableAttemptId}:${resumablePracticeMode ?? 'scheduled'}:${resumableSessionSegment ?? 'today'}`
        : `${planId}:${trainingAction ?? 'practice'}:${kind}:${readySegment ?? 'today'}:${readySignature}`;
    if (seenKeysRef.current.has(key)) return;
    seenKeysRef.current.add(key);
    setReminder({
      kind,
      key,
      resumablePracticeMode,
      resumableSessionSegment,
      readySegment,
      trainingAction,
    });
  }, [
    isBlocked,
    isPracticing,
    planId,
    readyCardIds,
    readySignature,
    resumableAttemptId,
    resumableSessionId,
    resumablePracticeMode,
    resumableSessionSegment,
    readySegment,
    trainingAction,
  ]);

  return {
    reminder,
    /** 关闭当前提醒，但保留本次总览访问内的去重记录。 */
    dismissReminder: () => setReminder(undefined),
  };
};
