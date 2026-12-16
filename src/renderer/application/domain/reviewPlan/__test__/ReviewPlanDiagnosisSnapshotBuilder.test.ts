// 计划级 AI 诊断快照构建测试。

import { createAiContextBudgetTools } from 'lib/ai/context/aiContextBudget';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardMemoryState,
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanEvaluation,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { describe, expect, it } from 'vitest';

import { buildReviewPlanDiagnosisSnapshot } from '../ReviewPlanDiagnosisSnapshotBuilder';

const NOW = Date.parse('2026-08-10T10:00:00+08:00');
const DAY_MS = 86_400_000;

const createBundle = (): ReviewPlanVersionBundle => ({
  plan: {
    id: 'plan-1',
    status: 'active',
    currentVersionId: 'version-2',
    graphSchemaVersion: 1,
    createdAt: NOW - 8 * DAY_MS,
    updatedAt: NOW,
  },
  version: {
    id: 'version-2',
    planId: 'plan-1',
    versionNumber: 2,
    title: '表达结构强化',
    goal: '稳定给出完整且有证据的回答',
    rationale: '根据既有复盘安排',
    durationDays: 14,
    dailyMinutes: 30,
    intensity: 'standard',
    successCriteria: [{ type: 'card_coverage', rate: 1 }],
    createdBy: 'ai',
    createdAt: NOW - 5 * DAY_MS,
  },
  stages: [
    {
      id: 'stage-1',
      planVersionId: 'version-2',
      order: 1,
      title: '建立结构',
      objective: '先结论再证据',
      focusAreas: ['完整度'],
      successCriteria: [{ type: 'minimum_attempts', count: 3 }],
      kind: 'main',
    },
    {
      id: 'stage-2',
      planVersionId: 'version-2',
      order: 2,
      title: '稳定表达',
      objective: '连续稳定输出',
      focusAreas: ['清晰度'],
      successCriteria: [{ type: 'rating_streak', rating: 'good', count: 2 }],
      kind: 'main',
    },
  ],
  cards: [
    {
      planVersionId: 'version-2',
      stageId: 'stage-1',
      cardId: 'card-1',
      priority: 'high',
      reason: '核心卡',
      source: 'existing_card',
      baselineScore: 58,
    },
    {
      planVersionId: 'version-2',
      stageId: 'stage-1',
      cardId: 'card-2',
      priority: 'medium',
      reason: '补充卡',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-2',
      stageId: 'stage-2',
      cardId: 'card-3',
      priority: 'low',
      reason: '后续卡',
      source: 'existing_card',
    },
  ],
  newCardIntents: [],
});

const createAttempt = (input: {
  id: string;
  cardId: string;
  completedAt: number;
  rating?: PracticeAttempt['selfRating'];
  planId?: string;
  planVersionId?: string;
  questionText?: string;
}): PracticeAttempt => ({
  id: input.id,
  cardId: input.cardId,
  planId: input.planId ?? 'plan-1',
  planVersionId: input.planVersionId ?? 'version-2',
  practiceMode: 'scheduled',
  answerText: `不得发送的完整回答 ${input.id}`,
  audioBindings: [
    {
      segmentId: `segment-${input.id}`,
      storageRef: `/private/${input.id}.wav`,
      durationSec: 30,
      effectiveSpeechSec: 25,
      capturedAt: input.completedAt,
      boundAt: input.completedAt,
      providerId: 'macos',
      transcriptionText: `不得发送的转写 ${input.id}`,
    },
  ],
  selfRating: input.rating ?? 'hard',
  aiReviewArtifactId: `review-${input.id}`,
  cardSnapshot: {
    cardId: input.cardId,
    contentVersion: 1,
    questionText: input.questionText ?? `问题 ${input.cardId}`,
    summary: `不得发送的完整参考答案 ${input.id}`,
    capturedAt: input.completedAt - 1_000,
  },
  status: 'completed',
  startedAt: input.completedAt - 60_000,
  completedAt: input.completedAt,
});

const createReview = (score: number): CardReviewMetadata =>
  ({
    version: 2,
    status: 'ready',
    generatedAt: NOW,
    inputCompleteness: 'with_candidate_answer',
    inputHash: `hash-${score}`,
    intent: '验证表达结构',
    expectedCapabilities: ['结构化表达'],
    dimensions: {
      relevance: {
        score,
        detail: {
          gap: '结论不够直接',
          improvementAction: '先给出一句结论',
        },
      },
      coverage: {
        score: score - 5,
        detail: {
          gap: '缺少边界条件',
          improvementAction: '补充失败路径',
        },
      },
    },
    overall: { summary: '结构存在，但证据仍需补齐' },
    reviewFocus: '结论、证据与边界条件',
    priority: 'high',
    scoreProfile: {
      rubricVersion: 1,
      dimensions: {
        relevance: { score },
        reliability: { score },
        coverage: { score: score - 5 },
        substantiation: { score: score - 10 },
        clarity: { score },
      },
      contributions: {
        relevance: 10,
        reliability: 20,
        coverage: 10,
        substantiation: 10,
        clarity: 10,
      },
      totalScore: score,
      scoreBand: 'partial',
    },
  }) as CardReviewMetadata;

const createEvaluation = (attemptIds: string[]): ReviewPlanEvaluation => ({
  id: 'evaluation-1',
  planId: 'plan-1',
  planVersionId: 'version-2',
  windowStartAt: NOW - 4 * DAY_MS,
  windowEndAt: NOW,
  evaluatedAttemptIds: attemptIds,
  diagnoses: [],
  triggerMode: 'manual',
  triggerReasons: [
    {
      code: 'repeated_difficulty',
      tone: 'focus',
      evidence: [
        { kind: 'card', cardId: 'card-1' },
        { kind: 'practice_attempt', attemptId: 'attempt-1' },
        { kind: 'practice_attempt', attemptId: 'attempt-2' },
      ],
    },
    {
      code: 'stage_stagnation',
      tone: 'watch',
      evidence: [
        { kind: 'practice_attempt', attemptId: 'attempt-2' },
        { kind: 'metric', metricId: 'inactive_days', value: 3 },
      ],
    },
    {
      code: 'queue_overload',
      tone: 'watch',
      evidence: [
        { kind: 'metric', metricId: 'deferred_card_count', value: 2 },
      ],
    },
    {
      code: 'ai_score_decline',
      tone: 'focus',
      evidence: attemptIds.slice(0, 4).map(attemptId => ({
        kind: 'practice_attempt' as const,
        attemptId,
      })),
    },
    {
      code: 'ai_coverage_gap',
      tone: 'watch',
      evidence: [
        { kind: 'metric', metricId: 'ai_review_coverage', value: 60 },
      ],
    },
    {
      code: 'progress_checkpoint',
      tone: 'stable',
      evidence: [
        { kind: 'metric', metricId: 'completed_attempt_count', value: 5 },
      ],
    },
  ],
  aiStatus: 'not_requested',
  inputFingerprint: 'fingerprint-1',
  createdAt: NOW,
});

const createInput = () => {
  const attempts = [1, 2, 3, 4, 5].map(index =>
    createAttempt({
      id: `attempt-${index}`,
      cardId: index < 3 ? 'card-1' : index < 5 ? 'card-2' : 'card-3',
      completedAt: NOW - (6 - index) * 60_000,
    })
  );
  return {
    bundle: createBundle(),
    evaluation: createEvaluation(attempts.map(item => item.id)),
    attempts: [
      ...attempts,
      createAttempt({
        id: 'attempt-old-version',
        cardId: 'card-1',
        completedAt: NOW - 2 * DAY_MS,
        planVersionId: 'version-1',
      }),
      createAttempt({
        id: 'attempt-other-plan',
        cardId: 'card-1',
        completedAt: NOW - DAY_MS,
        planId: 'plan-2',
      }),
    ],
    reviewsByAttemptId: Object.fromEntries(
      attempts.map((item, index) => [item.id, createReview(80 - index * 5)])
    ),
    cardsById: {
      'card-1': {
        cardId: 'card-1',
        questionText: '如何用结构化方式说明技术决策？',
        metadata: { secret: '不得发送的卡片元数据' },
        contentVersion: 1,
      },
      'card-2': {
        cardId: 'card-2',
        questionText: '如何解释失败边界？',
        metadata: {},
        contentVersion: 1,
      },
      'card-3': {
        cardId: 'card-3',
        questionText: '如何总结复盘行动？',
        metadata: {},
        contentVersion: 1,
      },
    },
    memoryStates: [
      {
        cardId: 'card-1',
        state: 'relearning',
        dueAt: NOW,
        stability: 1.2,
        difficulty: 8.1,
        elapsedDays: 1,
        scheduledDays: 1,
        learningSteps: 2,
        repetitions: 4,
        lapses: 2,
        schedulerVersion: 'fsrs-v1',
        version: 4,
      } satisfies CardMemoryState,
    ],
    reviewLogs: [] as CardReviewLog[],
    queue: {
      id: 'queue-1',
      queueDate: '2026-08-10',
      items: [
        {
          id: 'queue-item-1',
          queueDate: '2026-08-10',
          cardId: 'card-1',
          planIds: ['plan-1'],
          stageIds: ['stage-1'],
          reasonCodes: ['overdue' as const],
          availability: 'ready' as const,
          availableAt: NOW - 1_000,
          rank: 1,
          estimatedMinutes: 4,
          memoryVersion: 3,
          ruleVersion: 'queue-v1',
        },
      ],
      candidateCount: 3,
      deferredCount: 2,
      generatedAt: NOW,
      ruleVersion: 'queue-v1',
    },
    now: NOW,
    inputBudgetTokens: 100_000,
  };
};

describe('buildReviewPlanDiagnosisSnapshot', () => {
  it('从现有真相源构建六类触发均可解释的短引用快照', () => {
    const result = buildReviewPlanDiagnosisSnapshot(createInput());

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.snapshot.requiredFindings?.map(item => item.code)).toEqual([
      'repeated_difficulty',
      'stage_stagnation',
      'queue_overload',
      'ai_score_decline',
      'ai_coverage_gap',
      'progress_checkpoint',
    ]);
    const stageStagnation = result.snapshot.requiredFindings?.find(
      item => item.code === 'stage_stagnation'
    );
    const aiCoverageGap = result.snapshot.requiredFindings?.find(
      item => item.code === 'ai_coverage_gap'
    );
    expect(stageStagnation?.fact).toContain('没有新增有效练习');
    expect(aiCoverageGap?.fact).toContain('AI 单卡复盘');
    expect(result.snapshot).not.toHaveProperty('triggers');
    expect(result.snapshot.plan).toMatchObject({
      title: '表达结构强化',
      durationDays: 14,
      elapsedDays: 5,
      remainingDays: 9,
    });
    expect(result.snapshot.execution.queue).toEqual({
      readyCount: 1,
      laterCount: 0,
      deferredCount: 2,
      overdueCount: 1,
    });
    expect(result.snapshot.stages.map(item => item.stageRef)).toEqual([
      'S1',
      'S2',
    ]);
    expect(result.snapshot.evidenceCards[0]).toMatchObject({
      cardRef: 'C1',
      stageRef: 'S1',
      baselineScore: 58,
      memory: { state: 'relearning', lapses: 2 },
    });
    expect(result.snapshot.evidenceCards[0].attempts[0]).toMatchObject({
      attemptRef: 'A3',
      reviewSummary: '结构存在，但证据仍需补齐',
      gaps: ['结论不够直接', '缺少边界条件'],
      improvementActions: ['先给出一句结论', '补充失败路径'],
    });
    expect(result.snapshot.inputCompleteness).toEqual({
      availableCardCount: 3,
      includedCardCount: 3,
      availableAttemptCount: 7,
      includedAttemptCount: 5,
      budgetLimited: false,
      selectionLimited: true,
      selectionReason: 'priority_sampling',
    });
    expect(Object.values(result.referenceMap.attempts)).toEqual(
      expect.arrayContaining(['attempt-1', 'attempt-2'])
    );
  });

  it('历史证据按优先级抽样时标注策略原因而不是误报预算不足', () => {
    const input = createInput();
    input.evaluation = { ...input.evaluation, triggerReasons: [] };
    input.attempts = input.attempts.filter(
      attempt => attempt.id === 'attempt-1' || attempt.id === 'attempt-2'
    );

    const result = buildReviewPlanDiagnosisSnapshot(input);

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.snapshot.inputCompleteness).toMatchObject({
      availableAttemptCount: 2,
      includedAttemptCount: 1,
      budgetLimited: false,
      selectionLimited: true,
      selectionReason: 'priority_sampling',
    });
  });

  it('新阶段策略诊断输入包含全卡聚合指标和五项程序门控', () => {
    const input = createInput();
    input.bundle = {
      ...input.bundle,
      stages: input.bundle.stages.map((stage, index) => ({
        ...stage,
        policy: {
          policyVersion: 'stage-policy-v1',
          template: index === 0 ? 'baseline' : 'stabilize',
          scope: 'all_cards',
          minCoverage: 1,
          minMastery: index === 0 ? 55 : 75,
          maxWeakCardRate: index === 0 ? 1 : 0.25,
          minSpacedRecallCoverage: index === 0 ? 0 : 0.6,
          requireRecentPassForRiskCards: index > 0,
          provenance: 'system_policy',
        },
      })),
    };

    const result = buildReviewPlanDiagnosisSnapshot(input);

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.snapshot.execution).toMatchObject({
      coverage: expect.any(Number),
      mastery: expect.any(Number),
      weakCardRate: expect.any(Number),
      spacedRecallCoverage: expect.any(Number),
      riskCardCount: expect.any(Number),
    });
    expect(result.snapshot.stages[0]?.policyGates).toHaveLength(5);
    expect(result.snapshot.stages[0]?.rules).toEqual([]);
    expect(result.snapshot.stages[0]).toMatchObject({
      stageTemplate: 'baseline',
      scope: 'all_cards',
    });
  });

  it('诊断快照把 FSRS 日志传给聚合器计算间隔回忆覆盖', () => {
    const input = createInput();
    input.reviewLogs.push({
      id: 'log-1',
      cardId: 'card-1',
      attemptId: 'attempt-1',
      rating: 'good',
      reviewedAt: NOW - 3 * 60_000,
      stateBefore: {
        cardId: 'card-1',
        state: 'review',
        dueAt: NOW - 10 * 60_000,
        lastReviewedAt: NOW - DAY_MS,
        stability: 1,
        difficulty: 5,
        elapsedDays: 1,
        scheduledDays: 1,
        learningSteps: 0,
        repetitions: 2,
        lapses: 0,
        schedulerVersion: 'fsrs-v1',
        version: 3,
      },
      stateAfter: {
        cardId: 'card-1',
        state: 'review',
        dueAt: NOW + DAY_MS,
        stability: 2,
        difficulty: 5,
        elapsedDays: 1,
        scheduledDays: 2,
        learningSteps: 0,
        repetitions: 3,
        lapses: 0,
        schedulerVersion: 'fsrs-v1',
        version: 4,
      },
      schedulerVersion: 'fsrs-v1',
    });

    const result = buildReviewPlanDiagnosisSnapshot(input);

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.snapshot.execution.spacedRecallCoverage).toBeGreaterThan(0);
  });

  it('不发送音频、完整回答、完整参考答案和卡片元数据', () => {
    const result = buildReviewPlanDiagnosisSnapshot(createInput());

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    const serialized = JSON.stringify(result.snapshot);
    expect(serialized).not.toContain('不得发送的完整回答');
    expect(serialized).not.toContain('不得发送的转写');
    expect(serialized).not.toContain('不得发送的完整参考答案');
    expect(serialized).not.toContain('不得发送的卡片元数据');
    expect(serialized).not.toContain('storageRef');
    expect(serialized).not.toContain('audioBindings');
  });

  it('预算不足时按完整卡片舍弃低优先级证据且不截断 JSON', () => {
    const input = createInput();
    const questionByCardId = new Map(
      Object.values(input.cardsById).map(card => [
        card.cardId,
        `${card.questionText}${'证据'.repeat(300)}`,
      ])
    );
    for (const card of Object.values(input.cardsById)) {
      card.questionText = questionByCardId.get(card.cardId) ?? card.questionText;
    }
    const budgetTools = createAiContextBudgetTools({
      estimateTokens: content => content.length,
    });
    const result = buildReviewPlanDiagnosisSnapshot({
      ...input,
      inputBudgetTokens: 4_500,
      budgetTools,
    });

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.estimatedTokens).toBeLessThanOrEqual(4_500);
    expect(result.snapshot.inputCompleteness.budgetLimited).toBe(true);
    expect(result.snapshot.evidenceCards.length).toBeGreaterThan(0);
    expect(result.snapshot.evidenceCards.length).toBeLessThan(3);
    for (const card of result.snapshot.evidenceCards) {
      expect(card.questionTitle).toBe(questionByCardId.get(
        result.referenceMap.cards[card.cardRef]
      ));
    }
  });

  it('核心计划结构超过预算时返回稳定错误而不产生残缺快照', () => {
    const result = buildReviewPlanDiagnosisSnapshot({
      ...createInput(),
      inputBudgetTokens: 10,
      budgetTools: createAiContextBudgetTools({
        estimateTokens: content => content.length,
      }),
    });

    expect(result).toMatchObject({
      status: 'budget_insufficient',
      errorCode: 'diagnosis_input_budget_insufficient',
      budgetTokens: 10,
    });
  });
});
