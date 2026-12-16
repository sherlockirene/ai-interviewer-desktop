// 专注复习会话的持久化契约。

import type { DailyQueueRecommendation } from './practiceTypes';

/** 专注复习会话允许持久化的生命周期状态。 */
export const REVIEW_PRACTICE_SESSION_STATUSES = [
  'active',
  'completed',
  'abandoned',
] as const;

/** 专注复习会话的生命周期状态。 */
export type ReviewPracticeSessionStatus =
  (typeof REVIEW_PRACTICE_SESSION_STATUSES)[number];

/** 专注复习会话的进入方式。 */
export type ReviewPracticeMode =
  | 'scheduled'
  | 'reinforcement'
  | 'consolidation'
  | 'exam';

/** 一轮专注复习中可持久化、可重复卡片的稳定队列项。 */
export interface ReviewPracticeQueueItem {
  /** 队列项唯一标识；同一卡片的正式项和补救项必须不同。 */
  id: string;
  /** 当前队列项指向的原子卡片。 */
  cardId: string;
  /** 当前项会推进正式排期，还是只保存补救/巩固/考试证据。 */
  practiceMode: ReviewPracticeMode;
  /** 补救项所对应的正式 Attempt；自主强化项可为空。 */
  sourceAttemptId?: string;
  /** 创建本轮时冻结的建议日标记；只提示，不限制复习。 */
  recommendation?: DailyQueueRecommendation;
}

/** 一次可暂停、恢复并稳定推进的专注复习会话。 */
export interface ReviewPracticeSession {
  /** 复习会话唯一标识。 */
  sessionId: string;
  /** 会话所属的长期复习计划。 */
  planId: string;
  /** 会话开始时锁定的不可变计划版本。 */
  planVersionId: string;
  /** 按正式排期、巩固一轮或由用户主动发起强化/考试。 */
  practiceMode: ReviewPracticeMode;
  /** 本轮唯一稳定队列；新卡不改写旧顺序，单次重来补救可插入提前卡之前。 */
  queueItems: ReviewPracticeQueueItem[];
  /** 当前卡片在稳定顺序中的零基索引。 */
  currentIndex: number;
  /** 当前未完成练习记录；尚未创建回答时可为空。 */
  currentAttemptId?: string;
  /** 当前会话生命周期状态。 */
  status: ReviewPracticeSessionStatus;
  /** 本轮会话首次开始时间。 */
  startedAt: number;
  /** 草稿、队列位置或状态最近一次持久化时间。 */
  updatedAt: number;
  /** 完成全部稳定队列的时间；未完成时为空。 */
  completedAt?: number;
}
