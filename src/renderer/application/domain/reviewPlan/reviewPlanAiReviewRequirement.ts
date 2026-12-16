// 统一判断旧版阶段是否需要 AI 评分复盘。

import type { ReviewPlanStage } from 'shared/review-plan/types';

/**
 * 新版 stagePolicy 阶段只由程序门控；只有 legacy 阶段才读取 AI criteria。
 */
export const requiresAiReviewForStage = (
  /** 当前活动阶段；没有活动阶段时不提出额外要求。 */
  stage: ReviewPlanStage | undefined
): boolean =>
  Boolean(
    stage &&
      !stage.policy &&
      stage.successCriteria.some(rule => rule.type === 'ai_score_threshold')
  );
