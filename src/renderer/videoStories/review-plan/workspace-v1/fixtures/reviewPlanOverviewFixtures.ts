// E02 复习计划总览「前/后」对照展示模型：把两份领域快照交给真实
// reviewPlanOverviewMapper 生成，队列减一、完成回执等差异全部由真实调度逻辑算出。
import { mapReviewPlanBundleToOverview } from 'renderer/features/reviewPlan/model/reviewPlanOverviewMapper';
import {
  reviewPlanOverviewAfterInput,
  reviewPlanOverviewBeforeInput,
} from './reviewPlanDomainSnapshot';

/** 复习前的总览：目标卡仍在今日待办。 */
export const reviewPlanWorkspaceOverviewBeforeFixture =
  mapReviewPlanBundleToOverview(reviewPlanOverviewBeforeInput);

/** 复习后的总览：目标卡迁为“今天已完成”，给出下一次复习回执。 */
export const reviewPlanWorkspaceOverviewAfterFixture =
  mapReviewPlanBundleToOverview(reviewPlanOverviewAfterInput);
