import { describe, expect, it } from 'vitest';
import type {
  ReviewPlanVersionBundle,
  DailyQueueReasonCode,
} from 'shared/review-plan/types';
import type { GenerateDailyReviewQueueInput } from '../ReviewQueueService';
import { collectReviewQueueCandidates } from '../ReviewQueueCandidateBuilder';
import { resolveDailyQueuePracticeMode } from '../ReviewQueueItemMapper';

const bundle: ReviewPlanVersionBundle = {
  plan: {
    id: 'queue-module-plan',
    status: 'active',
    currentVersionId: 'queue-module-version',
    graphSchemaVersion: 1,
    createdAt: 1,
    updatedAt: 2,
  },
  version: {
    id: 'queue-module-version',
    planId: 'queue-module-plan',
    versionNumber: 1,
    title: '队列模块测试计划',
    goal: '验证队列边界',
    rationale: '验证同卡来源合并',
    durationDays: 7,
    dailyMinutes: 20,
    intensity: 'standard',
    successCriteria: [],
    createdBy: 'system',
    createdAt: 1,
  },
  stages: [
    {
      id: 'queue-module-stage',
      planVersionId: 'queue-module-version',
      order: 1,
      title: '基线摸底',
      objective: '完成首次作答',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
    },
  ],
  cards: [
    {
      planVersionId: 'queue-module-version',
      stageId: 'queue-module-stage',
      cardId: 'card-1',
      priority: 'high',
      reason: '模块测试卡',
      source: 'existing_card',
    },
  ],
  newCardIntents: [],
};

const input: GenerateDailyReviewQueueInput = {
  queueDate: '2026-08-19',
  dayStartsAt: 0,
  dayEndsAt: 86_399_999,
  generatedAt: 1,
  bundles: [bundle],
  memoryStates: [],
};

describe('ReviewQueueService module boundaries', () => {
  it('候选构建器合并同卡的阶段来源和新卡来源', () => {
    const result = collectReviewQueueCandidates(input);
    const candidate = result.candidates.get('card-1');

    expect(candidate).toBeDefined();
    expect([...candidate!.reasonCodes].sort()).toEqual(
      (['new_card', 'stage_priority'] as DailyQueueReasonCode[]).sort()
    );
  });

  it('队列条目映射器把纯阶段补强映射为强化练习', () => {
    expect(resolveDailyQueuePracticeMode(['stage_priority'])).toBe(
      'reinforcement'
    );
  });
});
