// 复习计划今日队列与练习活动的展示模型。

import type {
  DailyQueueReasonCode,
  DailyQueueRecommendation,
} from 'shared/review-plan/types';

/** 今日队列中的一张去重卡片。 */
export interface ReviewQueueItemDisplayModel {
  /** 队列项标识。 */
  id: string;
  /** 真实卡片标识。 */
  cardId: string;
  /** 卡片问题标题。 */
  title: string;
  /** 当前卡片入队原因。 */
  reasonLabels: string[];
  /** 当前卡片入队原因的稳定语义码，供逻辑与视觉映射使用。 */
  reasonCodes?: readonly DailyQueueReasonCode[];
  /** 预计完成分钟数。 */
  estimatedMinutes: number;
  /** 程序建议日程中的位置；不影响提前复习。 */
  recommendation?: DailyQueueRecommendation;
  /** 到期或建议复习时间的本地化说明。 */
  scheduleLabel: string;
  /** FSRS 或队列调度器给出的精确建议复习时间，用于本地倒计时。 */
  scheduleAt?: number;
  /** 当前卡片现在可练，或仅展示今天稍后的排期。 */
  availability: 'ready' | 'later';
  /** 当前卡片尚待练习或今天已经完成。 */
  status: 'pending' | 'completed_today';
  /** 今日完成态卡片最新一次正式练习的自评。 */
  selfRatingLabel?: string;
  /** 今日完成态卡片最新一次正式练习的完成时间。 */
  completedAtLabel?: string;
  /** 卡片所属阶段的用户可读标签。 */
  stageLabel: string;
  /** 当前 FSRS 记忆状态。 */
  memoryLabel: string;
  /** 为什么把卡片安排在当前位置。 */
  arrangementExplanation: string;
  /** 正式 FSRS 任务或不改变正式排期的额外强化练习。 */
  mode?: 'scheduled' | 'reinforcement';
}

/** 今日练习矩阵中的结果点，仅承担历史结果的颜色语义。 */
export type ReviewTodayActivityResultTone =
  | 'mastery'
  | 'easy'
  | 'hard'
  | 'again';

/** 今日练习矩阵中的一张卡片历史摘要。 */
export interface ReviewTodayActivityRecordDisplayModel {
  /** 历史记录稳定标识。 */
  id: string;
  /** 可与当前队列卡片对应的真实卡片标识。 */
  cardId: string;
  /** 卡片问题短标题。 */
  title: string;
  /** 按时间顺序排列的结果圆点语义。 */
  resultTones: readonly ReviewTodayActivityResultTone[];
  /** 本卡今日累计练习次数。 */
  practiceCount: number;
}

/** 今日练习事件概览，由真实完成态 Attempt 聚合，不参与当前队列。 */
export interface ReviewTodayActivityDisplayModel {
  /** 今日发生练习的去重卡片数。 */
  cardCount: number;
  /** 今日全部练习事件次数。 */
  practiceCount: number;
  /** 今日练习推进的阶段条件数。 */
  progressedCriteriaCount: number;
  /** 固定高度滚动矩阵中的卡片历史摘要。 */
  records: ReviewTodayActivityRecordDisplayModel[];
}
