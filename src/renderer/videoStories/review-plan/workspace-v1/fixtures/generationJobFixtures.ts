// E02 计划生成任务展示模型：第 3/4 幕「确认并继续」后进入的生成遮罩数据源。
// 遮罩只读取 status 与 missingLabels，这里定格在正在组织训练阶段的 generating 态。
import type { ReviewPlanGenerationJob } from 'shared/review-plan/types';
import { STORY_NOW } from './storyClock';

/** 第 4 幕：计划正在真实生成中的持久化任务定格。 */
export const reviewPlanWorkspaceGenerationJobFixture: ReviewPlanGenerationJob =
  {
    id: 'generation-cache-consistency',
    requestId: 'request-cache-consistency',
    planId: 'plan-backend',
    directionProposalId: 'direction-cache-consistency',
    destination: { kind: 'new_plan' },
    cards: [
      {
        cardId: 'card-cache-consistency',
        questionTitle: '在高并发下如何保证缓存与数据库一致性？',
        reviewFocus: '一致性目标、并发竞争与失败补偿',
        priority: 'high',
        baselineScore: 65,
      },
      {
        cardId: 'card-idempotency',
        questionTitle: '重试机制如何避免重复执行？',
        reviewFocus: '幂等键与人工补偿证据',
        priority: 'high',
      },
    ],
    status: 'generating',
    attempt: 1,
    missingLabels: [],
    createdAt: STORY_NOW - 4_000,
    updatedAt: STORY_NOW,
  };
