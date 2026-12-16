// 自主强化候选必须由真实练习与复盘事实确定性推导。
import { describe, expect, it } from 'vitest';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import { buildReinforcementCandidates } from '../ReinforcementCandidateService';

const bundle = {
  plan: { id: 'plan-1', status: 'active' },
  version: { id: 'version-1', createdAt: 0 },
  stages: [{ id: 'stage-1', order: 1 }],
  cards: [
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-strong',
      priority: 'medium',
      reason: '稳定卡',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-weak',
      priority: 'high',
      reason: '薄弱卡',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-new',
      priority: 'low',
      reason: '未覆盖卡',
      source: 'existing_card',
    },
  ],
  newCardIntents: [],
} as unknown as ReviewPlanVersionBundle;

describe('buildReinforcementCandidates', () => {
  it('优先推荐低 AI 分、自评偏弱和未练习卡并保留全部可选卡', () => {
    const result = buildReinforcementCandidates({
      bundle,
      cardTitles: {
        'card-strong': '稳定题',
        'card-weak': '薄弱题',
        'card-new': '未练题',
      },
      attempts: [
        {
          id: 'attempt-strong',
          cardId: 'card-strong',
          planId: 'plan-1',
          practiceMode: 'scheduled',
          audioBindings: [],
          answerText: '稳定回答',
          cardSnapshot: {
            cardId: 'card-strong',
            contentVersion: 1,
            questionText: '稳定题',
            capturedAt: 1,
          },
          selfRating: 'easy',
          aiReviewArtifactId: 'review-strong',
          status: 'completed',
          startedAt: 1,
          completedAt: 2,
        },
        {
          id: 'attempt-weak',
          cardId: 'card-weak',
          planId: 'plan-1',
          practiceMode: 'scheduled',
          audioBindings: [],
          answerText: '薄弱回答',
          cardSnapshot: {
            cardId: 'card-weak',
            contentVersion: 1,
            questionText: '薄弱题',
            capturedAt: 2,
          },
          selfRating: 'hard',
          aiReviewArtifactId: 'review-weak',
          status: 'completed',
          startedAt: 2,
          completedAt: 3,
        },
      ],
      reviewsByAttemptId: {
        'attempt-strong': {
          status: 'ready',
          scoreProfile: { totalScore: 88 },
        } as never,
        'attempt-weak': {
          status: 'ready',
          scoreProfile: { totalScore: 54 },
        } as never,
      },
    });

    expect(result.map(item => item.cardId)).toEqual([
      'card-weak',
      'card-new',
      'card-strong',
    ]);
    expect(result[0]).toMatchObject({
      recommended: true,
      latestAiScore: 54,
      reasons: expect.arrayContaining(['AI 评分偏低', '最近自评需巩固']),
    });
    expect(result[1]).toMatchObject({
      recommended: true,
      reasons: ['尚未练习'],
    });
    expect(result[2]?.recommended).toBe(false);
  });

  it('共享卡来自其他计划时仍使用当前版本后的最新有效练习', () => {
    const result = buildReinforcementCandidates({
      bundle,
      cardTitles: { 'card-weak': '薄弱题' },
      attempts: [
        {
          id: 'attempt-current-plan',
          cardId: 'card-weak',
          planId: 'plan-1',
          planVersionId: 'version-1',
          practiceMode: 'scheduled',
          answerText: '旧回答',
          audioBindings: [],
          cardSnapshot: {
            cardId: 'card-weak',
            contentVersion: 1,
            questionText: '薄弱题',
            capturedAt: 10,
          },
          selfRating: 'good',
          status: 'completed',
          startedAt: 10,
          completedAt: 20,
        },
        {
          id: 'attempt-other-plan',
          cardId: 'card-weak',
          planId: 'plan-2',
          planVersionId: 'version-2',
          practiceMode: 'scheduled',
          answerText: '最新回答',
          audioBindings: [],
          cardSnapshot: {
            cardId: 'card-weak',
            contentVersion: 1,
            questionText: '薄弱题',
            capturedAt: 30,
          },
          selfRating: 'hard',
          status: 'completed',
          startedAt: 30,
          completedAt: 40,
        },
      ],
      reviewsByAttemptId: {
        'attempt-current-plan': {
          status: 'ready',
          scoreProfile: { totalScore: 82 },
        } as never,
        'attempt-other-plan': {
          status: 'ready',
          scoreProfile: { totalScore: 48 },
        } as never,
      },
    });

    expect(result.find(item => item.cardId === 'card-weak')).toMatchObject({
      latestAiScore: 48,
      recommended: true,
      reasons: expect.arrayContaining(['AI 评分偏低', '最近自评需巩固']),
    });
  });
});
