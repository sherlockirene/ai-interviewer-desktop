// 复习计划共享契约的类型和结构守卫测试。

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { REVIEW_PRACTICE_SESSION_STATUSES } from '../practiceSessionTypes';
import type {
  CardMemoryState,
  DailyQueueItem,
  NewCardIntent,
  PendingReviewPlanPatch,
  PracticeAttempt,
  ReviewPlan,
  ReviewPlanCard,
  ReviewPlanEvaluation,
  ReviewPlanGraphState,
  ReviewPlanProposal,
  ReviewPracticeSession,
  ReviewPlanStage,
  ReviewPlanVersion,
  StudyDirectionProposal,
} from '../types';

const practiceSession: ReviewPracticeSession = {
  sessionId: 'practice-session-1',
  planId: 'plan-1',
  planVersionId: 'version-1',
  practiceMode: 'scheduled',
  queueItems: [
    {
      id: 'scheduled:card-1',
      cardId: 'card-1',
      practiceMode: 'scheduled',
    },
    {
      id: 'scheduled:card-2',
      cardId: 'card-2',
      practiceMode: 'scheduled',
    },
  ],
  currentIndex: 0,
  currentAttemptId: 'attempt-current',
  status: 'active',
  startedAt: 1_754_000_000_000,
  updatedAt: 1_754_000_001_000,
};

const contractPath = resolve(
  process.cwd(),
  'src/shared/review-plan/types.ts'
);

const direction: StudyDirectionProposal = {
  id: 'direction-1',
  source: {
    kind: 'session_review',
    sessionId: 'session-1',
    reviewFingerprint: 'review-fingerprint-1',
  },
  suggestion: {
    id: 'suggestion-1',
    title: '证据化表达',
    reason: '多题缺少可核对依据',
    expectedOutcome: '能够说明判断依据和结果',
    relatedEvidenceIds: ['Q1', 'Q3'],
    focusDimensions: ['substantiation'],
    priority: 'high',
  },
  relatedCardIds: ['card-1', 'card-3'],
  inputFingerprint: 'direction-input-1',
  status: 'available',
  createdAt: 1_754_000_000_000,
};

const successRule = {
  type: 'rating_streak',
  rating: 'good',
  count: 2,
} as const;

const proposal: ReviewPlanProposal = {
  title: '后端表达强化',
  goal: '稳定说明方案、边界和证据',
  rationale: '优先处理本轮反复出现的表达缺口',
  suggestedDurationDays: 14,
  suggestedDailyMinutes: 20,
  stages: [
    {
      order: 1,
      title: '证据补齐',
      objective: '为核心结论补充依据',
      focusAreas: ['判断依据', '结果验证'],
      relatedEvidenceIds: ['Q1'],
      successCriteria: [successRule],
    },
  ],
  cardAssignments: [
    {
      evidenceId: 'Q1',
      stageOrder: 1,
      priority: 'high',
      reason: '该题直接暴露证据不足',
    },
  ],
  newCardIntents: [
    {
      stageOrder: 1,
      topic: '失败恢复',
      reason: '现有卡片没有覆盖补偿失败',
      difficulty: 'intermediate',
      evaluationFocus: ['失败窗口', '补偿策略'],
      suggestedCount: 1,
    },
  ],
  successCriteria: [successRule],
};

const plan: ReviewPlan = {
  id: 'plan-1',
  status: 'active',
  currentVersionId: 'version-1',
  graphSchemaVersion: 1,
  createdAt: 1_754_000_000_000,
  updatedAt: 1_754_000_000_000,
};

const version: ReviewPlanVersion = {
  id: 'version-1',
  planId: plan.id,
  versionNumber: 1,
  directionProposalId: direction.id,
  title: proposal.title,
  goal: proposal.goal,
  rationale: proposal.rationale,
  durationDays: proposal.suggestedDurationDays,
  dailyMinutes: proposal.suggestedDailyMinutes,
  intensity: 'standard',
  successCriteria: proposal.successCriteria,
  createdBy: 'ai',
  createdAt: 1_754_000_000_000,
};

const stage: ReviewPlanStage = {
  id: 'stage-1',
  planVersionId: version.id,
  order: 1,
  title: '证据补齐',
  objective: '为核心结论补充依据',
  focusAreas: ['判断依据'],
  successCriteria: [successRule],
  kind: 'main',
};

const membership: ReviewPlanCard = {
  planVersionId: version.id,
  stageId: stage.id,
  cardId: 'card-1',
  priority: 'high',
  reason: '本轮高收益复习卡',
  source: 'existing_card',
};

const newCardIntent: NewCardIntent = {
  id: 'intent-1',
  planVersionId: version.id,
  stageId: stage.id,
  proposal: proposal.newCardIntents[0],
  status: 'pending',
  createdAt: 1_754_000_000_000,
};

const attempt: PracticeAttempt = {
  id: 'attempt-1',
  cardId: membership.cardId,
  planId: plan.id,
  planVersionId: version.id,
  answerText: '先更新数据库，再通过可靠事件删除缓存。',
  audioBindings: [
    {
      segmentId: 'audio-1',
      storageRef: 'audio://attempt-1',
      durationSec: 42,
      effectiveSpeechSec: 35,
      capturedAt: 1_754_000_000_000,
      boundAt: 1_754_000_001_000,
      providerId: 'macos',
    },
  ],
  selfRating: 'good',
  aiReviewArtifactId: 'artifact-1',
  cardSnapshot: {
    cardId: membership.cardId,
    contentVersion: 2,
    questionText: '如何保证缓存与数据库一致性？',
    summary: '缓存一致性方案',
    keyPoints: ['更新顺序', '失败恢复'],
    explanation: '需要说明失败窗口、重试和幂等。',
    capturedAt: 1_754_000_000_000,
  },
  status: 'completed',
  startedAt: 1_754_000_000_000,
  completedAt: 1_754_000_060_000,
};

const memory: CardMemoryState = {
  cardId: membership.cardId,
  state: 'review',
  dueAt: 1_754_086_400_000,
  stability: 5.2,
  difficulty: 6.1,
  elapsedDays: 2,
  scheduledDays: 5,
  learningSteps: 0,
  repetitions: 4,
  lapses: 1,
  lastReviewedAt: attempt.completedAt,
  schedulerVersion: 'fsrs-6',
  version: 4,
};

const queueItem: DailyQueueItem = {
  id: 'queue-item-1',
  queueDate: '2026-07-22',
  cardId: membership.cardId,
  planIds: [plan.id],
  stageIds: [stage.id],
  reasonCodes: ['near_due', 'stage_priority'],
  availability: 'later',
  availableAt: memory.dueAt,
  rank: 1,
  estimatedMinutes: 4,
  memoryVersion: memory.version,
  ruleVersion: 'review-queue-v1',
};

const patch: PendingReviewPlanPatch = {
  id: 'patch-1',
  planId: plan.id,
  baseVersionId: version.id,
  proposalArtifactId: 'artifact-patch-1',
  summary: '增加短期失败恢复训练',
  rationale: '连续两次遗漏失败窗口',
  changeLevel: 'minor',
  status: 'pending',
  createdAt: 1_754_000_000_000,
};

const graphState: ReviewPlanGraphState = {
  planId: plan.id,
  baseVersionId: version.id,
  operation: 'adjust',
  directionProposalId: direction.id,
  proposalArtifactId: patch.proposalArtifactId,
  pendingPatchId: patch.id,
  retryCount: 0,
  graphSchemaVersion: 1,
};

const evaluation: ReviewPlanEvaluation = {
  id: 'evaluation-1',
  planId: plan.id,
  planVersionId: version.id,
  windowStartAt: 1_754_000_000_000,
  windowEndAt: 1_754_086_400_000,
  evaluatedAttemptIds: [attempt.id],
  diagnoses: [
    {
      id: 'diagnosis-1',
      title: '失败恢复需要优先补强',
      detail: '当前卡片仍缺少失败窗口与补偿策略。',
      tone: 'focus',
      source: 'ai',
      evidence: [
        { kind: 'practice_attempt', attemptId: attempt.id },
        { kind: 'card', cardId: attempt.cardId },
      ],
    },
  ],
  triggerMode: 'automatic',
  triggerReasons: [
    {
      code: 'repeated_difficulty',
      tone: 'focus',
      evidence: [{ kind: 'practice_attempt', attemptId: attempt.id }],
    },
  ],
  aiStatus: 'ready',
  aiArtifactId: 'artifact-evaluation-1',
  inputFingerprint: 'evaluation-input-1',
  createdAt: 1_754_086_400_000,
};

describe('review plan shared contracts', () => {
  it('provides the public contract entry with Chinese documentation', () => {
    expect(existsSync(contractPath)).toBe(true);
    const source = existsSync(contractPath)
      ? readFileSync(contractPath, 'utf8')
      : '';
    expect(source).toContain('复习计划共享契约');
    expect(source).toContain('export type {');
  });

  it('keeps the confirmed card-plan-attempt relationships typed', () => {
    expectTypeOf(direction).toMatchTypeOf<StudyDirectionProposal>();
    expectTypeOf(proposal).toMatchTypeOf<ReviewPlanProposal>();
    expectTypeOf(plan).toMatchTypeOf<ReviewPlan>();
    expectTypeOf(version).toMatchTypeOf<ReviewPlanVersion>();
    expectTypeOf(stage).toMatchTypeOf<ReviewPlanStage>();
    expectTypeOf(membership).toMatchTypeOf<ReviewPlanCard>();
    expectTypeOf(newCardIntent).toMatchTypeOf<NewCardIntent>();
    expectTypeOf(attempt).toMatchTypeOf<PracticeAttempt>();
    expectTypeOf(memory).toMatchTypeOf<CardMemoryState>();
    expectTypeOf(queueItem).toMatchTypeOf<DailyQueueItem>();
    expectTypeOf(patch).toMatchTypeOf<PendingReviewPlanPatch>();
    expectTypeOf(graphState).toMatchTypeOf<ReviewPlanGraphState>();
    expectTypeOf(evaluation).toMatchTypeOf<ReviewPlanEvaluation>();
    expectTypeOf(practiceSession).toMatchTypeOf<ReviewPracticeSession>();
    expect(queueItem.cardId).toBe(attempt.cardId);
  });

  it('keeps practice session lifecycle values stable for persistence', () => {
    expect(REVIEW_PRACTICE_SESSION_STATUSES).toEqual([
      'active',
      'completed',
      'abandoned',
    ]);
  });
});
