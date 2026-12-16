import { describe, expect, it, vi } from 'vitest';
import { createTestAiTaskPresentationScope } from 'renderer/application/flows/ai/__test__/createTestAiTaskPresentationScope';

import { InterviewerAssessmentService } from '../InterviewerAssessmentService';
import type {
  CandidateAssessmentExecutor,
  CandidateAssessmentExecutorResult,
} from '../CandidateAssessmentUseCase';
import { completeDelivery } from './interviewerReviewTestFixtures';
import { createAiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';

const assessment: CandidateAssessmentExecutorResult['assessment'] = {
  correctness: 'good',
  score: 85,
  summary: '回答完整',
  strengths: ['主流程清晰'],
  weaknesses: [],
  gapAnalysis: '',
  followUpAdvice: [],
  capabilityScores: [],
  riskFlags: [],
  suggestedDecision: 'pass',
};

const createCard = () => ({
  cardId: 'card-1',
  questionText: '解释缓存',
  summary: '缓存摘要',
  keyPoints: ['命中策略'],
  explanation: '缓存完整说明',
  metadata: { candidateAnswerText: '候选人回答' },
});

const readySessionReview = {
  overallSummary: '旧整轮评分',
  dimensionSummary: [],
  strengths: [],
  weaknesses: [],
  hiringRecommendation: 'yes' as const,
  nextRoundAdvice: [],
};

describe('InterviewerAssessmentService', () => {
  it('forwards the user-selected follow-up intent without regenerating assessment', async () => {
    const latestCard = createCard();
    const nextQuestionExecutor = {
      suggestNextQuestion: vi.fn().mockResolvedValue(
        completeDelivery({
          questionText: '请补充缓存失效条件。',
          referenceAnswer: {
            summary: '说明失效条件。',
            keyPoints: ['过期', '主动失效', '一致性'],
            explanation: '应结合业务一致性要求说明缓存何时失效。',
          },
          rationale: '补齐当前回答缺少的失效策略。',
          evaluationFocus: ['失效条件'],
          difficulty: 'intermediate' as const,
        })
      ),
    };
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const service = new InterviewerAssessmentService({
      aiExecutor: { assessCandidateAnswer: vi.fn() },
      nextQuestionExecutor,
      now: () => 100,
      getFullCard: vi.fn(async () => latestCard),
      getSession: vi.fn(() => ({ id: 'session-1', metadata: {} })),
      updateCard,
      updateSession: vi.fn().mockResolvedValue(undefined),
    });

    await service.regenerateNextQuestion({
      sessionId: 'session-1',
      cardId: 'card-1',
      nextQuestionIntent: 'follow_up',
    });

    expect(nextQuestionExecutor.suggestNextQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ nextQuestionIntent: 'follow_up' })
    );
    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          nextQuestionDraft: expect.objectContaining({
            status: 'generating',
            nextQuestionIntent: 'follow_up',
          }),
        }),
      })
    );
  });

  it('drops a late result when the reference answer changes', async () => {
    let latestCard = createCard();
    const aiExecutor: CandidateAssessmentExecutor = {
      assessCandidateAnswer: vi.fn(async () => {
        latestCard = { ...latestCard, explanation: '请求期间修改' };
        return completeDelivery({ assessment });
      }),
    };
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const service = new InterviewerAssessmentService({
      aiExecutor,
      now: () => 100,
      getFullCard: vi.fn(async () => latestCard),
      getSession: vi.fn(() => ({ id: 'session-1', metadata: {} })),
      updateCard,
      updateSession: vi.fn().mockResolvedValue(undefined),
    });

    await service.generate({ sessionId: 'session-1', cardId: 'card-1' });

    expect(updateCard).not.toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({ status: 'ready' }),
        }),
      })
    );
  });

  it('marks an existing session review stale after a fresh assessment is saved', async () => {
    const latestCard = createCard();
    const session = {
      id: 'session-1',
      metadata: {
        interviewerReview: {
          status: 'ready' as const,
          result: readySessionReview,
          assessedCardIds: ['card-1'],
          unassessedCardIds: [],
          updatedAt: 50,
        },
      },
    };
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const service = new InterviewerAssessmentService({
      aiExecutor: {
        assessCandidateAnswer: vi
          .fn()
          .mockResolvedValue(completeDelivery({ assessment })),
      },
      now: () => 100,
      getFullCard: vi.fn(async () => latestCard),
      getSession: vi.fn(() => session),
      updateCard: vi.fn().mockResolvedValue(undefined),
      updateSession,
    });

    await service.generate({ sessionId: 'session-1', cardId: 'card-1' });

    expect(updateSession).toHaveBeenCalledWith('session-1', {
      metadata: expect.objectContaining({
        interviewerReview: expect.objectContaining({
          status: 'stale',
          result: readySessionReview,
          updatedAt: 100,
        }),
      }),
    });
  });

  it('does not mark the session review stale after the public delivery context expires', async () => {
    const latestCard = createCard();
    const session = {
      id: 'session-1',
      metadata: {
        interviewerReview: {
          status: 'ready' as const,
          result: readySessionReview,
          assessedCardIds: ['card-1'],
          unassessedCardIds: [],
          updatedAt: 50,
        },
      },
    };
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const service = new InterviewerAssessmentService({
      aiExecutor: {
        assessCandidateAnswer: vi.fn(async () =>
          createAiTaskBusinessDelivery({
            outcome: {
              status: 'complete',
              result: { assessment },
              terminalReason: 'completed',
            },
            // 中文：评分持久化失败测试绑定独立的候选人评分请求。
            presentationScope: createTestAiTaskPresentationScope({
              sessionId: 'session-1',
              taskType: 'interviewer-candidate-assessment',
              target: 'card',
              cardId: 'card-1',
              requestIdPrefix: 'interviewer-assessment',
            }),
            context: {
              canCommit: () => false,
              acceptCommit: () => false,
              runGuardedCommit: vi.fn().mockResolvedValue(false),
              registerAfterCommit: vi.fn(),
              completeCommit: vi.fn().mockResolvedValue(false),
            },
          })
        ),
      },
      now: () => 100,
      getFullCard: vi.fn(async () => latestCard),
      getSession: vi.fn(() => session),
      updateCard: vi.fn().mockResolvedValue(undefined),
      updateSession,
    });

    await service.generate({ sessionId: 'session-1', cardId: 'card-1' });

    expect(updateSession).not.toHaveBeenCalled();
  });
});
