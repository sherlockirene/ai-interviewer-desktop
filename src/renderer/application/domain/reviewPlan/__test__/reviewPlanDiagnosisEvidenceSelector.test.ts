// 计划级 AI 诊断证据优先级测试。

import type {
  PracticeAttempt,
  ReviewPlanEvaluation,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { describe, expect, it } from 'vitest';

import { selectReviewPlanDiagnosisEvidence } from '../reviewPlanDiagnosisEvidenceSelector';

const bundle = {
  plan: { id: 'plan-1' },
  version: { id: 'version-1', createdAt: 100 },
  stages: [
    { id: 'stage-active', order: 1 },
    { id: 'stage-later', order: 2 },
  ],
  cards: [
    { cardId: 'card-direct', stageId: 'stage-later', priority: 'low' },
    { cardId: 'card-active-high', stageId: 'stage-active', priority: 'high' },
    { cardId: 'card-recent', stageId: 'stage-later', priority: 'medium' },
  ],
} as ReviewPlanVersionBundle;

const attempts = [
  { id: 'attempt-direct-old', cardId: 'card-direct', completedAt: 200 },
  { id: 'attempt-direct-new', cardId: 'card-direct', completedAt: 300 },
  { id: 'attempt-active', cardId: 'card-active-high', completedAt: 400 },
  { id: 'attempt-recent', cardId: 'card-recent', completedAt: 500 },
].map(item => ({
  ...item,
  planId: 'plan-1',
  planVersionId: 'version-1',
  practiceMode: 'scheduled' as const,
  answerText: `有效回答 ${item.id}`,
  audioBindings: [],
  cardSnapshot: {
    cardId: item.cardId,
    contentVersion: 1,
    questionText: item.cardId,
    capturedAt: item.completedAt,
  },
  status: 'completed' as const,
  startedAt: item.completedAt - 1,
})) satisfies PracticeAttempt[];

const evaluation = {
  triggerMode: 'manual',
  triggerReasons: [
    {
      code: 'repeated_difficulty',
      tone: 'focus',
      evidence: [
        { kind: 'card', cardId: 'card-direct' },
        { kind: 'practice_attempt', attemptId: 'attempt-direct-new' },
      ],
    },
  ],
} as ReviewPlanEvaluation;

describe('selectReviewPlanDiagnosisEvidence', () => {
  it('优先直接证据，其次当前阶段高优先级，最后近期卡片', () => {
    const result = selectReviewPlanDiagnosisEvidence({
      bundle,
      evaluation,
      attempts,
      activeStageId: 'stage-active',
    });

    expect(result.map(item => item.cardId)).toEqual([
      'card-direct',
      'card-active-high',
      'card-recent',
    ]);
    expect(result[0].attemptIds).toEqual(['attempt-direct-new']);
    expect(result[1].attemptIds).toEqual(['attempt-active']);
    expect(result[2].attemptIds).toEqual(['attempt-recent']);
  });

  it('AI 分数下降触发完整保留参与比较的四次练习', () => {
    const result = selectReviewPlanDiagnosisEvidence({
      bundle,
      evaluation: {
        ...evaluation,
        triggerReasons: [
          {
            code: 'ai_score_decline',
            tone: 'focus',
            evidence: attempts.map(item => ({
              kind: 'practice_attempt' as const,
              attemptId: item.id,
            })),
          },
        ],
      },
      attempts,
      activeStageId: 'stage-active',
    });

    expect(result.flatMap(item => item.attemptIds)).toEqual([
      'attempt-direct-old',
      'attempt-direct-new',
      'attempt-active',
      'attempt-recent',
    ]);
  });

  it('不把没有文字和音频证据的完成态记录发送给诊断 AI', () => {
    const result = selectReviewPlanDiagnosisEvidence({
      bundle,
      evaluation: {
        ...evaluation,
        triggerReasons: [
          {
            code: 'repeated_difficulty',
            tone: 'focus',
            evidence: [
              { kind: 'card', cardId: 'card-direct' },
              { kind: 'practice_attempt', attemptId: 'attempt-empty' },
              { kind: 'practice_attempt', attemptId: 'attempt-direct-new' },
            ],
          },
        ],
      },
      attempts: [
        ...attempts,
        {
          ...attempts[0]!,
          id: 'attempt-empty',
          cardId: 'card-direct',
          answerText: '   ',
          audioBindings: [],
        },
      ],
      activeStageId: 'stage-active',
    });

    expect(result[0]?.attemptIds).toEqual(['attempt-direct-new']);
  });
});
