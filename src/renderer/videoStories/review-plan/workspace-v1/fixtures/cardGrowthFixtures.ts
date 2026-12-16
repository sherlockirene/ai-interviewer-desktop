// E02 成长概览「前/后」对照展示模型：把目标卡作答态与揭晓态的 Practice 模型交给
// 真实 cardGrowthMapper 派生，趋势数据点 +1 由“当前回答获得单卡复盘”这一真实事实
// 触发，而非手写；基线分复用入池时冻结的同一份评分。
import { buildCardGrowthDisplayModel } from 'renderer/features/reviewPlan/model/cardGrowthMapper';
import {
  practiceCardAnsweringFixture,
  practiceCardRevealedFixture,
} from './practiceCardFixtures';
import {
  WORKSPACE_CARD_BASELINE_SCORES,
  WORKSPACE_TARGET_CARD_ID,
} from './reviewPlanDomainSnapshot';

/** 目标卡入池时冻结的基线分，趋势图以此画出可对照的基线。 */
const targetBaselineScore =
  WORKSPACE_CARD_BASELINE_SCORES[WORKSPACE_TARGET_CARD_ID];

/** 复习前：当前回答尚无复盘，趋势只含三次历史数据点。 */
export const cardGrowthBeforeFixture = buildCardGrowthDisplayModel({
  practice: practiceCardAnsweringFixture,
  baselineScore: targetBaselineScore,
});

/** 复习后：当前回答获得单卡复盘，趋势新增“最近”数据点并排出下次复习。 */
export const cardGrowthAfterFixture = buildCardGrowthDisplayModel({
  practice: practiceCardRevealedFixture,
  nextReviewLabel: '3 天后',
  baselineScore: targetBaselineScore,
});
