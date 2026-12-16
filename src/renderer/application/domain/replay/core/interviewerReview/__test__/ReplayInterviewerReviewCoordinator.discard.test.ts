import { describe, expect, it, vi } from 'vitest';

const { assessmentGenerate } = vi.hoisted(() => ({
  assessmentGenerate: vi.fn(),
}));

vi.mock('../../../interviewerReview/InterviewerAssessmentService', () => ({
  InterviewerAssessmentService: vi.fn().mockImplementation(() => ({
    isGenerationConfigured: () => true,
    isNextQuestionGenerationConfigured: () => false,
    generate: assessmentGenerate,
    regenerateNextQuestion: vi.fn(),
    markSessionReviewStale: vi.fn(),
  })),
}));

import { createReplayStateStore } from '../../read/interviewReplayState';
import { ReplayInterviewerReviewCoordinator } from '../ReplayInterviewerReviewCoordinator';

describe('ReplayInterviewerReviewCoordinator discarded 终态', () => {
  it('输入变化导致评分 discarded 时结束本地 generating 状态', async () => {
    assessmentGenerate.mockResolvedValue('discarded');
    const state = createReplayStateStore();
    const card = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q',
      summary: 'A',
      createdAt: 1,
      metadata: {
        interviewerAssessment: {
          version: 2,
          status: 'generating',
          inputHash: 'old-input',
          updatedAt: 1,
        },
      },
    };
    state.setViewState({
      selectedSessionId: 'session-1',
      selectedSession: {
        id: 'session-1',
        title: '会话',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      cards: [card],
    });
    const coordinator = new ReplayInterviewerReviewCoordinator({
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      loadFullCards: vi.fn().mockResolvedValue([card]),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText: vi.fn().mockResolvedValue(undefined),
      } as never,
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    await coordinator.generateAssessment('session-1', 'card-1');

    expect(state.getViewState().cards[0]?.metadata?.interviewerAssessment).toMatchObject({
      status: 'stale',
    });
  });

  it('评分结果未保存时不覆盖同卡片其他任务的本地 generating 状态', async () => {
    assessmentGenerate.mockResolvedValue({
      result: {
        patch: {
          metadata: {
            review: { status: 'stale' },
            interviewerAssessment: { status: 'ready' },
          },
        },
      },
      terminalEvent: {
        status: 'persistence_failed',
        hasUsableResult: true,
      },
    });
    const state = createReplayStateStore();
    const card = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q',
      summary: 'A',
      createdAt: 1,
      metadata: {
        review: {
          version: 2,
          status: 'generating',
          inputHash: 'review-input',
          updatedAt: 1,
        },
      },
    };
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [card],
    });
    const coordinator = new ReplayInterviewerReviewCoordinator({
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      loadFullCards: vi.fn().mockResolvedValue([card]),
      persistCardUpdate: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      boundAudioTranscription: {
        cancel: vi.fn(),
        completeMissingText: vi.fn().mockResolvedValue(undefined),
      } as never,
      createCardFromInput: vi.fn().mockResolvedValue(null),
    });

    await coordinator.generateAssessment('session-1', 'card-1');

    expect(state.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'generating',
    });
  });
});
