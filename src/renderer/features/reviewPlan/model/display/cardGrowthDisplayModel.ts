// 单张卡片历次练习和成长趋势展示模型。

import type { ReviewPlanDisplayStatus } from './commonDisplayModels';
import type { PracticeCardDisplayModel } from './practiceCardDisplayModel';

/** 卡片成长详情的常驻概览。 */
export interface CardGrowthSummaryDisplayModel {
  /** 卡片累计完成练习次数。 */
  attemptCount: number;
  /** AI 评分覆盖次数说明。 */
  aiCoverageLabel: string;
  /** 最近一次有效 AI 分数。 */
  latestScoreLabel?: string;
  /** 下一次算法排期说明。 */
  nextReviewLabel?: string;
  /** 调度器给出的真实下次复习时间；不以格式化标签反推时间。 */
  nextReviewAtTimestamp?: number;
}

/** 同一卡片的一次真实练习趋势点。 */
export interface CardGrowthTrendPointDisplayModel {
  /** 对应的练习标识。 */
  attemptId: string;
  /** 横轴显示名称。 */
  label: string;
  /** 当前练习的真实 AI 分数；未生成有效复盘时为空。 */
  score?: number;
  /** 当前练习的用户四级自评；历史数据缺失时为空。 */
  selfRating?: 'again' | 'hard' | 'good' | 'easy';
}

/** 单张原子卡片的成长详情展示输入。 */
export interface CardGrowthDisplayModel {
  /** 卡片进入复习池时已有的 AI 分数；没有可靠来源时为空。 */
  baselineScore?: number;
  /** 成长详情当前状态。 */
  status: ReviewPlanDisplayStatus;
  /** Growth 直接组合的完整 Practice 卡片，是卡片与 Attempt 的唯一展示事实源。 */
  practice: PracticeCardDisplayModel;
  /** 当前卡片跨计划的成长概览。 */
  summary: CardGrowthSummaryDisplayModel;
  /** 仅由真实 AI 分数和用户自评组成的同卡趋势。 */
  trend: CardGrowthTrendPointDisplayModel[];
  /** 数据缺失、版本变化或归档说明。 */
  statusMessage?: string;
}
