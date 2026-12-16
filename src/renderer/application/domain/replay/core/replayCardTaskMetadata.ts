// Replay 卡片持久化快照与本地 AI 任务运行态的合并边界。

import type { InterviewCard } from 'shared/interview-replay/types';

/** 中文：卡片上可能暂存任务运行态的 metadata 字段；终态由输入快照覆盖。 */
const REPLAY_TASK_METADATA_KEYS = [
  'review',
  'interviewerAssessment',
  'nextQuestionDraft',
] as const;

type ReplayTaskMetadataKey = (typeof REPLAY_TASK_METADATA_KEYS)[number];

const readStatus = (value: unknown): string | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  const status = (value as { status?: unknown }).status;
  return typeof status === 'string' ? status : undefined;
};

const isGeneratingTaskMetadata = (value: unknown): boolean => {
  if (readStatus(value) === 'generating') return true;
  if (typeof value !== 'object' || value === null) return false;
  return readStatus((value as { attempt?: unknown }).attempt) === 'generating';
};

/** 中文：只保留另一个任务仍在运行的本地投影，不阻止持久化 stale。 */
const shouldPreserveActiveTaskMetadata = (
  /** 中文：写回前内存中的任务状态。 */
  currentValue: unknown,
  /** 中文：持久化或其他任务写回的同名状态。 */
  incomingValue: unknown,
  /** 中文：本次 metadata 是否明确包含该任务字段。 */
  hasIncomingValue: boolean
): boolean =>
  isGeneratingTaskMetadata(currentValue) &&
  (!hasIncomingValue || readStatus(incomingValue) === 'stale');

/** 中文：合并卡片 metadata，并保护仍在运行任务的本地状态投影。 */
export const mergeReplayCardTaskMetadata = (
  /** 中文：当前内存卡片 metadata，可能包含未持久化的 generating。 */
  currentMetadata: Record<string, unknown> | undefined,
  /** 中文：本次业务写回带来的 metadata 补丁。 */
  incomingMetadata: Record<string, unknown> | undefined
): Record<string, unknown> | undefined => {
  const nextMetadata = {
    ...(currentMetadata ?? {}),
    ...(incomingMetadata ?? {}),
  };

  for (const key of REPLAY_TASK_METADATA_KEYS) {
    const currentValue = currentMetadata?.[key];
    const hasIncomingValue = Boolean(
      incomingMetadata && Object.hasOwn(incomingMetadata, key)
    );
    if (
      shouldPreserveActiveTaskMetadata(
        currentValue,
        incomingMetadata?.[key],
        hasIncomingValue
      )
    ) {
      nextMetadata[key] = currentValue;
    }
  }

  return Object.keys(nextMetadata).length > 0 ? nextMetadata : undefined;
};

/** 中文：用持久化字段更新卡片，但不让数据库快照抹掉本地运行态。 */
export const reconcileReplayCardSnapshot = (
  /** 中文：写回前页面中的卡片快照。 */
  currentCard: InterviewCard | undefined,
  /** 中文：持久化层返回的最新完整卡片。 */
  persistedCard: InterviewCard
): InterviewCard => {
  const metadata = mergeReplayCardTaskMetadata(
    currentCard?.metadata,
    persistedCard.metadata
  );
  return metadata ? { ...persistedCard, metadata } : persistedCard;
};

/** 中文：保留任务字段键的类型导出，供结构测试和调用方复用。 */
export type { ReplayTaskMetadataKey };
