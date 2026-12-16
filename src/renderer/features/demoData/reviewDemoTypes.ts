import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';

/** Text locale used when materializing isolated demo review data. */
export type DemoReviewLocale = 'zh-CN' | 'en';

export interface DemoReviewCardBlueprint {
  /** 候选人的实际回答；同时作为两种模式评价的事实来源。 */
  candidateAnswerText: string;
  /** 固定五维的原始分数；权重与总分仍由生产评分函数计算。 */
  scores: Record<ReviewDimensionId, number>;
  /** 当前回答最值得保留的表现。 */
  strength: string;
  /** 当前回答最影响效果的缺口。 */
  gap: string;
  /** 下一次回答可直接执行的动作。 */
  action: string;
  /** 当前题能够提供证据的岗位能力。 */
  competency: string;
  /** 面试官需要继续核验的风险；空字符串表示没有显著风险。 */
  risk: string;
}

/** 一组深度示例的模式范围与逐卡业务内容。 */
export interface DemoReviewSessionBlueprint {
  /** 需要物化的示例会话 ID。 */
  sessionId: string;
  /** 是否生成面试者单卡与整轮复盘。 */
  candidateReview: boolean;
  /** 是否生成面试官单题与整轮评分。 */
  interviewerReview: boolean;
  /** 与基础会话卡片顺序严格对应的逐卡内容。 */
  cards: DemoReviewCardBlueprint[];
}
