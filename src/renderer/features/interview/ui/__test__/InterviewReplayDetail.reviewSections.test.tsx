// @vitest-environment jsdom
// 复盘详情测试：覆盖单卡复盘/评分、本轮复盘/评分、覆盖率确认与卡片分区布局。
import { act, type ComponentProps } from 'react';
import { fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InterviewReplayDetail } from '../InterviewReplayDetail';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import {
  baseViewState,
  clickButton,
  createMockSession,
  findButtonByLabel,
  renderDetail,
  setupInterviewReplayDetailTestLifecycle,
} from './interviewReplayDetailTestUtils';

setupInterviewReplayDetailTestLifecycle();

afterEach(() => {
  vi.useRealTimers();
});

describe('InterviewReplayDetail review sections', () => {
  it('uses the active card position and question text in the single-card header', () => {
    const { container } = renderDetail({
      session: createMockSession('review-header-context'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: '第一题：基础概念',
              isActive: false,
            },
            {
              cardId: 'card-2',
              questionText: '第二题：缓存策略选择',
              isActive: true,
              review: {
                status: 'ready',
                intent: '考察缓存取舍',
                reviewFocus: '补齐一致性边界',
                priority: 'medium',
              },
            },
          ],
          activeCardId: 'card-2',
          totalCount: 2,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    const header = container.querySelector('[data-review-section-header]');
    expect(header?.textContent).toContain('面试者视角');
    expect(header?.textContent).toContain('Q2 · 第二题：缓存策略选择');
  });

  it('lets an empty interviewer session generate its first question from free-form direction', () => {
    const onGenerateFirstQuestion = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('empty-interviewer'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        interviewMode: 'interviewer',
        cards: {
          all: [],
          activeCardId: null,
          totalCount: 0,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      firstQuestionStatus: 'idle',
      onGenerateFirstQuestion,
    });

    const direction = container.querySelector<HTMLTextAreaElement>(
      '[data-first-question-direction]'
    );
    expect(direction).not.toBeNull();
    expect(
      direction?.closest('[data-interview-empty-state]')
    ).not.toBeNull();
    act(() => {
      if (!direction) return;
      fireEvent.change(direction, {
        target: { value: '请生成 C++20 协程与资源安全方面的题' },
      });
    });
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-first-question-generate]')
        ?.click();
    });

    expect(onGenerateFirstQuestion).toHaveBeenCalledWith(
      '请生成 C++20 协程与资源安全方面的题'
    );
  });

  it('shows stale interviewer status on the corresponding card and session sections', () => {
    const session = createMockSession('stale-interviewer-review');
    const { container } = renderDetail({
      session: {
        ...session,
        metadata: {
          interviewerReview: {
            status: 'stale',
            result: {
              overallSummary: '旧整轮评分仍可见',
              dimensionSummary: [],
              strengths: [],
              weaknesses: [],
              hiringRecommendation: 'mixed',
              nextRoundAdvice: [],
            },
            assessedCardIds: ['card-1'],
            unassessedCardIds: [],
            updatedAt: 2,
          },
        },
      },
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        interviewMode: 'interviewer',
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: '问题',
              isActive: true,
              interviewerAssessment: {
                status: 'stale',
                inputHash: 'old-hash',
                updatedAt: 2,
                result: {
                  correctness: 'partial',
                  summary: '旧单题评分仍可见',
                  strengths: [],
                  weaknesses: [],
                  gapAnalysis: '',
                  followUpAdvice: [],
                  capabilityScores: [],
                  riskFlags: [],
                  suggestedDecision: 'follow_up',
                },
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview: () => {},
    });

    expect(container.textContent).toContain('评分已过期');
    expect(container.textContent).toContain(
      '部分单题内容已变化，请重新生成'
    );
    expect(container.textContent).toContain('旧单题评分仍可见');
    expect(container.textContent).toContain('旧整轮评分仍可见');
  });

  it('opens session review coverage confirmation when some card reviews are missing', () => {
    const onGenerateSessionReview = vi.fn();
    const onRequestSessionReviewCoverage = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('session-review-confirm'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              isActive: true,
              review: {
                status: 'ready',
                intent: '考察缓存',
                reviewFocus: '复习缓存',
                priority: 'medium',
              },
            },
            {
              cardId: 'card-2',
              questionText: 'Q2',
              isActive: false,
            },
          ],
          activeCardId: 'card-1',
          totalCount: 2,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview,
      onRequestSessionReviewCoverage,
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-session-review-primary-action]')
        ?.click();
    });

    expect(onGenerateSessionReview).not.toHaveBeenCalled();
    expect(onRequestSessionReviewCoverage).toHaveBeenCalledWith();
    expect(
      container.querySelector('[data-session-review-coverage-dialog]')
    ).toBeNull();
  });

  it('delegates coverage confirmation to the global dialog host', () => {
    const onGenerateSessionReview = vi.fn();
    const onRequestSessionReviewCoverage = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('session-review-direct-confirm'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              isActive: true,
              review: {
                status: 'ready',
                intent: '考察缓存',
                reviewFocus: '复习缓存',
                priority: 'medium',
              },
            },
            {
              cardId: 'card-2',
              questionText: 'Q2',
              isActive: false,
            },
          ],
          activeCardId: 'card-1',
          totalCount: 2,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview,
      onRequestSessionReviewCoverage,
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-session-review-primary-action]')
        ?.click();
    });
    expect(onGenerateSessionReview).not.toHaveBeenCalled();
    expect(onRequestSessionReviewCoverage).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector('[data-session-review-coverage-dialog]')
    ).toBeNull();
  });

  it('generates session review immediately when all cards are ready', () => {
    const onGenerateSessionReview = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('session-review-all-ready'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              isActive: true,
              review: {
                status: 'ready',
                intent: '考察缓存',
                reviewFocus: '复习缓存',
                priority: 'medium',
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview,
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-session-review-primary-action]')
        ?.click();
    });

    expect(onGenerateSessionReview).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector('[data-session-review-coverage-dialog]')
    ).toBeNull();
  });

  it('shows session review progress on the primary review button', () => {
    const onGenerateSessionReview = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('toolbar-progress'),
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview,
      reviewStatus: 'generating',
      reviewProgress: { phase: 'reviewing_cards', completed: 1, total: 3 },
    });

    const reviewButton = container.querySelector<HTMLButtonElement>(
      '[data-session-review-primary-action]'
    );

    expect(reviewButton?.textContent).toContain('1 / 3');
    expect(reviewButton?.disabled).toBe(true);
  });

  it('shows interviewer session review generating state from session metadata', () => {
    const session = createMockSession('interviewer-session-review-generating');
    const { container } = renderDetail({
      session: {
        ...session,
        metadata: {
          interviewerReview: {
            status: 'generating',
            assessedCardIds: ['card-1'],
            unassessedCardIds: [],
            updatedAt: 1,
          },
        },
      },
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        interviewMode: 'interviewer',
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview: () => {},
      reviewStatus: 'idle',
    });

    const reviewButton = container.querySelector<HTMLButtonElement>(
      '[data-session-review-primary-action]'
    );

    expect(reviewButton?.textContent).toContain('复盘中');
    expect(reviewButton?.disabled).toBe(true);
  });

  it('shows cancel action for interviewer session review generation', () => {
    const session = createMockSession('interviewer-session-review-no-cancel');
    const { container } = renderDetail({
      session: {
        ...session,
        metadata: {
          interviewerReview: {
            status: 'generating',
            assessedCardIds: ['card-1'],
            unassessedCardIds: [],
            updatedAt: 1,
          },
        },
      },
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        interviewMode: 'interviewer',
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview: () => {},
      onCancelReviewGeneration: vi.fn(),
      reviewStatus: 'idle',
    });

    expect(
      document.body.querySelector(
        '[data-session-review-progress-overlay] button'
      )
    ).not.toBeNull();
  });

  it('renders session review even when no active card is selected', () => {
    const { container } = renderDetail({
      session: {
        ...createMockSession('session-review-without-active-card'),
        metadata: {
          review: {
            status: 'ready',
            result: {
              overallSummary: '整场复盘摘要',
              capabilityThemes: ['React'],
              strengths: ['表达清晰'],
              weaknesses: ['边界不足'],
              priorityCards: [],
              nextStudyPlan: ['补齐状态边界'],
            },
          },
        },
      },
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [],
          activeCardId: null,
          totalCount: 0,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    expect(container.textContent).toContain('整场复盘摘要');
    expect(container.textContent).toContain('补齐状态边界');
  });

  it('renders replay detail content as separate ordered cards', () => {
    const { container } = renderDetail({
      session: {
        ...createMockSession('ordered-review-cards'),
        metadata: {
          review: {
            status: 'ready',
            result: {
              overallSummary: '整场复盘摘要',
              capabilityThemes: ['React'],
              strengths: ['表达清晰'],
              weaknesses: ['边界不足'],
              priorityCards: [],
              nextStudyPlan: ['补齐状态边界'],
            },
          },
        },
      },
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              candidateAnswerText: '候选人回答',
              isActive: true,
              review: {
                status: 'ready',
                intent: '考察缓存边界',
                reviewFocus: '复习缓存失效',
                priority: 'medium',
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onUpdateCandidateAnswer: vi.fn(),
    });

    const answerCard = container.querySelector('[data-replay-answer-card]');
    const candidateAnswerCard = container.querySelector(
      '[data-candidate-answer-card]'
    );
    const cardReviewCard = container.querySelector('[data-card-review-card]');
    const sessionReviewCard = container.querySelector(
      '[data-session-review-card]'
    );
    const replayDetailShell = container.querySelector(
      '[data-testid="replay-scroll-area"]'
    )?.parentElement;
    const replayReviewContent = container.querySelector(
      '[data-replay-review-content]'
    );

    expect(replayDetailShell).not.toBeNull();
    expect(replayReviewContent).not.toBeNull();
    expect(replayReviewContent?.className).toContain('w-full');
    expect(replayReviewContent?.className).not.toContain('max-w-6xl');
    expect(replayReviewContent?.className).not.toContain('mx-auto');
    expect(answerCard).not.toBeNull();
    expect(candidateAnswerCard).not.toBeNull();
    expect(cardReviewCard).not.toBeNull();
    expect(sessionReviewCard).not.toBeNull();
    expect(answerCard?.className).toContain('bg-[var(--ui-surface-card)]');
    expect(answerCard?.className).not.toContain(
      'bg-[var(--ui-surface-base)]'
    );
    expect(candidateAnswerCard?.className).toContain(
      'bg-[var(--ui-surface-card)]'
    );
    expect(candidateAnswerCard?.className).not.toContain(
      'bg-[var(--ui-surface-base)]'
    );
    for (const token of [
      'rounded-2xl',
      'backdrop-blur',
      'bg-[var(--ui-surface-card)]',
      'ring-1',
      'shadow-[var(--ui-panel-shadow)]',
    ]) {
      expect(replayDetailShell?.className).not.toContain(token);
    }
    expect(cardReviewCard?.className).toContain(
      'bg-[var(--ui-review-area-single-surface)]'
    );
    expect(sessionReviewCard?.className).toContain(
      'bg-[var(--ui-review-area-session-surface)]'
    );
    expect(answerCard?.compareDocumentPosition(candidateAnswerCard as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(
      candidateAnswerCard?.compareDocumentPosition(cardReviewCard as Node)
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      cardReviewCard?.compareDocumentPosition(sessionReviewCard as Node)
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('regenerates the active card review from the card review section', () => {
    const onOverlayAction = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('card-review-regenerate'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              isActive: true,
              review: {
                status: 'ready',
                intent: '考察缓存边界',
                reviewFocus: '复习缓存失效',
                priority: 'medium',
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction,
      onUpdateSession: () => {},
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-card-review-regenerate]')
        ?.click();
    });

    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'GENERATE_CARD_REVIEW',
      cardId: 'card-1',
      force: true,
    });
  });

  it('wires the card recovery action from the detail page to the business callback', () => {
    const onRestoreCardReview = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('card-review-restore'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              isActive: true,
              review: {
                status: 'ready',
                intent: '考察缓存边界',
                expectedCapabilities: ['缓存失效处理'],
                reviewFocus: '复习缓存失效',
                priority: 'medium',
                candidateAssessment: {
                  correctness: 'correct',
                  strengths: ['能说明缓存失效场景'],
                  weaknesses: [],
                  gapAnalysis: '',
                  improvementAdvice: [],
                },
                attempt: {
                  status: 'error',
                  error: {
                    code: 'provider_timeout',
                    message: '本次更新超时，已保留上一次结果。',
                    retryable: true,
                  },
                },
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onRestoreCardReview,
    });

    const restoreButton = container.querySelector<HTMLButtonElement>(
      '[data-review-recovery-restore]'
    );
    expect(restoreButton?.textContent).toContain('返回上一次结果');

    act(() => {
      restoreButton?.click();
    });

    expect(onRestoreCardReview).toHaveBeenCalledWith('card-1');
  });

  it('wires the session recovery action from the detail page to the business callback', () => {
    const onRestoreSessionReview = vi.fn();
    const session = createMockSession('session-review-restore', {
      review: {
        version: 2,
        status: 'ready',
        result: candidateSessionReviewReadyFixture,
        attempt: {
          status: 'error',
          error: {
            code: 'provider_timeout',
            message: '本次更新超时，已保留上一次报告。',
            retryable: true,
          },
        },
      },
    });
    const { container } = renderDetail({
      session,
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview: () => {},
      onRestoreSessionReview,
    });

    const restoreButton = container.querySelector<HTMLButtonElement>(
      '[data-review-recovery-restore]'
    );
    expect(restoreButton?.textContent).toContain('返回上一次结果');

    act(() => {
      restoreButton?.click();
    });

    expect(onRestoreSessionReview).toHaveBeenCalledTimes(1);
  });

  it('offers a real cancel action while the active card assessment is generating', () => {
    const onOverlayAction = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('card-assessment-cancel'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        interviewMode: 'interviewer',
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              isActive: true,
              interviewerAssessment: {
                status: 'generating',
                updatedAt: 1,
              },
              nextQuestionDraft: {
                status: 'generating',
                sourceCardId: 'card-1',
                createdAt: 1,
                updatedAt: 1,
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction,
      onUpdateSession: () => {},
    });

    const cancel = container.querySelector<HTMLButtonElement>(
      '[data-card-review-cancel]'
    );
    expect(cancel?.textContent).toContain('取消');
    act(() => cancel?.click());
    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'CANCEL_CARD_REVIEW',
      cardId: 'card-1',
    });
    expect(
      container.querySelector('[data-interviewer-next-question-cancel]')
    ).toBeNull();
  });

  it('offers a separate cancel action while only next-question regeneration is running', () => {
    const onOverlayAction = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('next-question-cancel'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        interviewMode: 'interviewer',
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              isActive: true,
              interviewerAssessment: {
                status: 'ready',
                updatedAt: 1,
                result: {
                  correctness: 'good',
                  summary: '评分保留',
                  strengths: [],
                  weaknesses: [],
                  gapAnalysis: '',
                  followUpAdvice: [],
                  capabilityScores: [],
                  riskFlags: [],
                  suggestedDecision: 'pass',
                },
              },
              nextQuestionDraft: {
                status: 'generating',
                sourceCardId: 'card-1',
                createdAt: 1,
                updatedAt: 1,
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction,
      onUpdateSession: () => {},
    });

    const cancel = Array.from(document.body.querySelectorAll('button')).find(button => button.textContent?.includes('取消生成'));
    expect(cancel?.textContent).toContain('取消');
    act(() => cancel?.click());
    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'CANCEL_NEXT_QUESTION_DRAFT_GENERATION',
    });
  });

  it('renders the session review card and regenerates from that card', () => {
    const onGenerateSessionReview = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('session-review-card-action'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [{ cardId: 'card-1', questionText: 'Q1', isActive: true }],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview,
    });

    expect(container.querySelector('[data-session-review-card]')).not.toBeNull();

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-session-review-regenerate]')
        ?.click();
    });

    expect(onGenerateSessionReview).toHaveBeenCalledTimes(1);
  });

  it('AI 解读失败时使用独立重试入口并跳过覆盖率确认', () => {
    const onGenerateSessionReview = vi.fn();
    const onRetrySessionNarrative = vi.fn();
    const onRequestSessionReviewCoverage = vi.fn();
    const result = structuredClone(candidateSessionReviewReadyFixture);
    result.report.quality.narrativeStatus = 'error';
    result.report.quality.narrativeError = {
      code: 'invalid_replay_session_review',
      message: '模型未生成有效的本轮复盘，请重试或更换模型。',
      retryable: true,
    };
    const session = createMockSession('session-narrative-retry');
    const { container } = renderDetail({
      session: {
        ...session,
        metadata: {
          ...session.metadata,
          review: { version: 2, status: 'ready', result },
        },
      },
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview,
      onRetrySessionNarrative,
      onRequestSessionReviewCoverage,
    });

    const action = container.querySelector<HTMLButtonElement>(
      '[data-session-review-regenerate]'
    );
    expect(action?.textContent).toContain('重试 AI 解读');
    act(() => action?.click());

    expect(onRetrySessionNarrative).toHaveBeenCalledTimes(1);
    expect(onGenerateSessionReview).not.toHaveBeenCalled();
    expect(onRequestSessionReviewCoverage).not.toHaveBeenCalled();
  });

  it('shows a cancel action while session review is generating', () => {
    const onCancelReviewGeneration = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('toolbar-cancel-review'),
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview: () => {},
      onCancelReviewGeneration,
      reviewStatus: 'generating',
      reviewProgress: { phase: 'reviewing_cards', completed: 1, total: 3 },
    });

    const cancelButton = container.querySelector<HTMLButtonElement>(
      '[data-session-review-cancel-action]'
    );
    expect(cancelButton).toBeTruthy();

    act(() => {
      cancelButton?.click();
    });

    expect(onCancelReviewGeneration).toHaveBeenCalledTimes(1);
  });

  it('covers the detail with progress and delegates cancellation during session review', () => {
    const onCancelReviewGeneration = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('session-review-progress-overlay'),
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview: () => {},
      onCancelReviewGeneration,
      reviewStatus: 'generating',
      reviewProgress: {
        phase: 'reviewing_cards',
        completed: 1,
        total: 3,
        currentCardIndex: 2,
      },
    });

    const overlay = document.body.querySelector(
      '[data-session-review-progress-overlay]'
    );
    expect(overlay).toBeTruthy();
    expect(
      overlay
        ?.querySelector('[data-session-review-stage="reviewing_cards"]')
        ?.getAttribute('data-state')
    ).toBe('active');

    act(() => {
      overlay
        ?.querySelector<HTMLButtonElement>('[data-session-review-cancel]')
        ?.click();
    });

    expect(onCancelReviewGeneration).toHaveBeenCalledTimes(1);
  });

  it('shows a success ending only after a session task finishes', () => {
    vi.useFakeTimers();
    const props: ComponentProps<typeof InterviewReplayDetail> = {
      session: createMockSession('session-review-success'),
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview: vi.fn(),
      reviewStatus: 'generating',
      reviewProgress: {
        phase: 'generating_session',
        completed: 3,
        total: 3,
      },
    };
    const { root } = renderDetail(props);

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    act(() => {
      root.render(
        <MemoryRouter>
          <InterviewReplayDetail {...props} reviewStatus="ready" />
        </MemoryRouter>
      );
    });

    expect(document.body.textContent).toContain('整轮复盘已生成');
    expect(document.body.textContent).toContain('00:05');
    act(() => {
      document.body
        .querySelector<HTMLButtonElement>('[data-session-review-close]')
        ?.click();
    });
    expect(document.body.textContent).not.toContain('整轮复盘已生成');
  });

  it('shows a failed ending and retries from the failed phase', () => {
    const onRetrySessionReview = vi.fn();
    const props: ComponentProps<typeof InterviewReplayDetail> = {
      session: createMockSession('session-review-error'),
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview: vi.fn(),
      onRetrySessionReview,
      reviewStatus: 'generating',
      reviewProgress: {
        phase: 'generating_session',
        completed: 2,
        total: 3,
      },
    };
    const { container, root } = renderDetail(props);

    act(() => {
      root.render(
        <MemoryRouter>
          <InterviewReplayDetail {...props} reviewStatus="error" />
        </MemoryRouter>
      );
    });
    expect(document.body.textContent).toContain('整轮复盘生成失败');
    expect(
      document.body.querySelector('[data-session-review-progress-overlay]')
    ).toBeTruthy();
    expect(container.querySelector('[data-session-review-card]')).toBeNull();

    act(() => {
      document.body
        .querySelector<HTMLButtonElement>('[data-session-review-retry]')
        ?.click();
    });
    expect(onRetrySessionReview).toHaveBeenCalledWith('generating_session');
  });

  it('关闭整轮失败弹框后落到共享错误态并提供恢复动作', () => {
    const onGenerateSessionReview = vi.fn();
    const onRestoreSessionReview = vi.fn();
    const review = {
      version: 2 as const,
      status: 'error' as const,
      sourceCardCount: 0,
      sourceCardIds: [],
      unreviewedCardIds: [],
      error: {
        code: 'provider_error',
        message: '本轮复盘生成失败，请重试。',
        retryable: true,
      },
    };
    const session = createMockSession('session-review-error-state', {
      review,
    });
    const props: ComponentProps<typeof InterviewReplayDetail> = {
      session,
      showOverlayWhenEmpty: false,
      overlayViewState: { ...baseViewState, sessionReview: review },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview,
      onRestoreSessionReview,
      reviewStatus: 'generating',
      reviewProgress: {
        phase: 'generating_session',
        completed: 0,
        total: 0,
      },
    };
    const { container, root } = renderDetail(props);

    act(() => {
      root.render(
        <MemoryRouter>
          <InterviewReplayDetail {...props} reviewStatus="error" />
        </MemoryRouter>
      );
    });
    act(() => {
      document.body
        .querySelector<HTMLButtonElement>('[data-session-review-close]')
        ?.click();
    });

    expect(
      container.querySelector(
        '[data-candidate-review-state="error"][data-candidate-review-scope="session"]'
      )
    ).not.toBeNull();
    expect(container.querySelector('[data-review-recovery-retry]')).not.toBeNull();
    expect(
      container.querySelector('[data-review-recovery-restore]')
    ).not.toBeNull();

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-review-recovery-retry]')
        ?.click();
    });
    expect(onGenerateSessionReview).toHaveBeenCalledTimes(1);

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-review-recovery-restore]')
        ?.click();
    });
    expect(onRestoreSessionReview).toHaveBeenCalledTimes(1);
  });

  it('does not carry an ending popup into another interview session', () => {
    const props: ComponentProps<typeof InterviewReplayDetail> = {
      session: createMockSession('session-review-origin'),
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onGenerateSessionReview: vi.fn(),
      reviewStatus: 'generating',
      reviewProgress: {
        phase: 'generating_session',
        completed: 2,
        total: 3,
      },
    };
    const { root } = renderDetail(props);
    const nextSession = createMockSession('session-review-next');

    act(() => {
      root.render(
        <MemoryRouter>
          <InterviewReplayDetail {...props} session={nextSession} />
        </MemoryRouter>
      );
    });
    act(() => {
      root.render(
        <MemoryRouter>
          <InterviewReplayDetail
            {...props}
            session={nextSession}
            reviewStatus="ready"
          />
        </MemoryRouter>
      );
    });

    expect(document.body.textContent).not.toContain('整轮复盘已生成');
  });

  it('renders active card review editor and saves candidate answer', () => {
    vi.useFakeTimers();
    const onUpdateCandidateAnswer = vi.fn();
    const { container } = renderDetail({
      session: {
        ...createMockSession('review-panel'),
        metadata: {
          review: {
            status: 'ready',
            result: {
              overallSummary: '整场复盘摘要',
              capabilityThemes: [],
              strengths: [],
              weaknesses: ['需要补齐边界条件'],
              priorityCards: [],
              nextStudyPlan: [],
            },
          },
        },
      },
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              candidateAnswerText: '旧回答',
              review: {
                status: 'ready',
                intent: '考察缓存边界',
                reviewFocus: '复习缓存失效',
                priority: 'medium',
              },
              isActive: true,
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onUpdateCandidateAnswer,
    });

    expect(container.textContent).toContain('考察缓存边界');
    expect(container.textContent).toContain('整场复盘摘要');
    const textarea = container.querySelector('textarea');
    expect(textarea?.value).toBe('旧回答');

    act(() => {
      textarea!.value = '新的实际回答';
      textarea!.dispatchEvent(new Event('input', { bubbles: true }));
      vi.advanceTimersByTime(700);
    });

    expect(container.querySelector('[data-review-save-answer]')).toBeNull();
    expect(onUpdateCandidateAnswer).toHaveBeenCalledWith(
      'card-1',
      '新的实际回答'
    );
  });

  it('renders interviewer review panel and confirms next question draft in interviewer mode', () => {
    const onOverlayAction = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('interviewer-review', {
        interviewerReview: {
          status: 'ready',
          assessedCardIds: ['card-1'],
          unassessedCardIds: [],
          updatedAt: 30,
          result: {
            overallSummary: '候选人基础可用，但边界意识不足。',
            dimensionSummary: [
              {
                name: 'React 基础',
                score: 72,
                evidence: '能解释 useMemo 用途。',
              },
            ],
            strengths: ['表达清晰'],
            weaknesses: ['边界条件不足'],
            hiringRecommendation: 'mixed',
            nextRoundAdvice: ['下一轮重点追问工程实践'],
          },
        },
      }),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        interviewMode: 'interviewer',
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: '解释 useMemo',
              isActive: true,
              interviewerAssessment: {
                status: 'ready',
                updatedAt: 20,
                result: {
                  correctness: 'partial',
                  score: 72,
                  summary: '候选人理解基础用途，但边界不足。',
                  strengths: ['能说明缓存昂贵计算'],
                  weaknesses: ['缺少依赖变化说明'],
                  gapAnalysis: '没有说明缓存失效和重新计算条件。',
                  followUpAdvice: ['追问依赖数组变化'],
                  capabilityScores: [
                    {
                      name: 'React 基础',
                      score: 70,
                      evidence: '能描述 useMemo 的基础用途。',
                    },
                  ],
                  riskFlags: ['边界意识不足'],
                  suggestedDecision: 'follow_up',
                },
              },
              nextQuestionDraft: {
                status: 'ready',
                sourceCardId: 'card-1',
                questionText: 'useMemo 的依赖数组变化时会发生什么？',
                referenceAnswer: {
                  summary: '依赖变化时重新计算。',
                  keyPoints: ['依赖比较', '重新计算'],
                  explanation: 'React 会比较依赖数组。',
                },
                rationale: '继续考察缓存失效边界。',
                createdAt: 10,
                updatedAt: 10,
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction,
      onUpdateSession: () => {},
    });

    expect(container.textContent).toContain('单题评分');
    expect(container.textContent).toContain('候选人理解基础用途');
    expect(document.body.textContent).toContain('useMemo 的依赖数组变化');
    expect(container.textContent).toContain('候选人基础可用');

    clickButton(document.body, '继续追问');
    clickButton(document.body, '重新生成');
    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'REGENERATE_NEXT_QUESTION_DRAFT',
      nextQuestionIntent: 'follow_up',
      difficulty: 'standard',
    });

    clickButton(document.body, '切换话题');
    clickButton(document.body, '重新生成');
    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'REGENERATE_NEXT_QUESTION_DRAFT',
      nextQuestionIntent: 'change_topic',
      difficulty: 'standard',
    });

    clickButton(document.body, '确认下一题');

    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'CONFIRM_NEXT_QUESTION_DRAFT',
    });
  });

  it('在同一会话切换模式时只在面试官模式显示出题助手', () => {
    const props = {
      session: createMockSession('mode-visibility'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        interviewMode: 'interviewer' as const,
        cards: {
          all: [{ cardId: 'card-1', questionText: '当前题', isActive: true,
            nextQuestionDraft: { status: 'ready' as const, sourceCardId: 'card-1', questionText: '下一题', createdAt: 1, updatedAt: 1 } }],
          activeCardId: 'card-1', totalCount: 1, hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    };
    const { root } = renderDetail(props);
    expect(document.body.querySelector('[aria-label="出题助手"]')).toBeTruthy();
    act(() => root.render(<MemoryRouter><InterviewReplayDetail {...props} overlayViewState={{ ...props.overlayViewState, interviewMode: 'interviewee' }} /></MemoryRouter>));
    expect(document.body.querySelector('[aria-label="出题助手"]')).toBeNull();
  });

  it('renders interviewer next question draft from the active card metadata', () => {
    const { container } = renderDetail({
      session: createMockSession('interviewer-card-draft', {
        nextQuestionDraft: {
          status: 'ready',
          sourceCardId: 'card-2',
          questionText: '旧的会话级下一题不应展示',
          referenceAnswer: {
            summary: '旧摘要',
            keyPoints: ['旧要点'],
            explanation: '旧说明',
          },
          rationale: '旧原因',
          createdAt: 5,
          updatedAt: 5,
        },
      }),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        interviewMode: 'interviewer',
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: '解释 useMemo',
              isActive: true,
              nextQuestionDraft: {
                status: 'ready',
                sourceCardId: 'card-1',
                questionText: 'active card 的下一题建议',
                referenceAnswer: {
                  summary: 'active 摘要',
                  keyPoints: ['active 要点'],
                  explanation: 'active 说明',
                },
                rationale: 'active 原因',
                createdAt: 10,
                updatedAt: 10,
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      } as InterviewViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    expect(document.body.textContent).toContain('active card 的下一题建议');
    expect(container.textContent).not.toContain('旧的会话级下一题不应展示');
  });
});
