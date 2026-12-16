// 中文：仅替换计划列表 IO 的确定性结果；其余计划与练习能力沿用完整内存实现。
import { createFullApplicationAcceptanceReviewPlanBridge } from './fullApplicationAcceptanceReviewPlan';

/** 中文：首次读取失败可按正式重试恢复；无计划与错误不得混淆。 */
export function createAcceptanceReviewPlanBridge(
  /** 中文：当前场景的列表读取状态，缺省为完整计划。 */
  state: 'normal' | 'empty' | 'load-failed' = 'normal',
  examSession: boolean | 'scheduled' = false,
  language: 'zh-CN' | 'en' = 'zh-CN',
  /** 共用面试题卡数据源，模拟正式应用的 Cards 表。 */
  getReplayCard?: (
    cardId: string
  ) => import('shared/review-plan/types').ReviewPracticeCard | null
) {
  const bridge = createFullApplicationAcceptanceReviewPlanBridge(
    examSession,
    language,
    getReplayCard
  );
  let failNextRead = state === 'load-failed';
  return {
    ...bridge,
    listPlans: async (...args: Parameters<typeof bridge.listPlans>) => {
      if (state === 'empty') return [];
      if (failNextRead) {
        failNextRead = false;
        throw new Error('storybook_review_plan_read_failed');
      }
      return bridge.listPlans(...args);
    },
  };
}
