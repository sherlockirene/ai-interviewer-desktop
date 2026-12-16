import { describe, expect, it, vi } from 'vitest';

import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type { InterviewCard } from 'shared/interview-replay/types';
import { ReplayCardReviewWorkflow } from '../ReplayCardReviewWorkflow';
import { createReplayStateStore } from '../../read/interviewReplayState';

describe('ReplayCardReviewWorkflow', () => {
  it('单卡复盘写入失败时仍把有效结果保留在当前卡片本地投影', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '解释缓存边界',
          summary: '缓存计算结果。',
          keyPoints: ['依赖变化时重算。'],
          explanation: '缓存不等于阻止渲染。',
          createdAt: 1,
          metadata: { candidateAnswerText: '实际回答' },
        },
      ],
    });
    const generate = vi.fn().mockResolvedValue({
      review: {
        version: 2,
        status: 'ready',
        inputHash: 'review-hash',
        inputCompleteness: 'question_only',
        intent: '考察缓存边界',
        expectedCapabilities: ['理解缓存语义'],
        reviewFocus: '区分缓存和渲染控制。',
        priority: 'medium',
      },
      skipped: false,
      terminalEvent: {
        scope: {
          sessionId: 'session-1',
          taskType: 'replay-card-review',
          target: 'card',
          cardId: 'card-1',
          requestId: 'request-1',
        },
        status: 'persistence_failed',
        hasUsableResult: true,
        persistence: 'failed',
        occurredAt: new Date(1).toISOString(),
      },
    });
    const workflow = new ReplayCardReviewWorkflow({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      useCase: { generate } as never,
    });

    await workflow.generate('session-1', 'card-1');

    expect(state.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'ready',
      intent: '考察缓存边界',
    });
  });

  it('恢复单卡复盘时只清理失败尝试并持久化旧结果', async () => {
    const state = createReplayStateStore();
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const card = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释缓存边界',
      createdAt: 1,
      metadata: {
        review: {
          version: 2,
          status: 'ready',
          inputHash: 'old-hash',
          inputCompleteness: 'with_reference',
          intent: '旧的考察意图',
          expectedCapabilities: ['旧能力'],
          reviewFocus: '旧复习重点',
          priority: 'high',
          attempt: {
            /** 中文：模拟本次更新失败但旧结果仍存在。 */
            status: 'error',
            error: {
              code: 'provider_error',
              message: '本次生成失败',
              retryable: true,
            },
          },
        },
      },
    };
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [card],
    });
    const workflow = new ReplayCardReviewWorkflow({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      updateCard,
    });

    await workflow.restore('session-1', 'card-1');

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'ready',
            intent: '旧的考察意图',
          }),
        }),
      })
    );
    expect(
      state.getViewState().cards[0]?.metadata?.review
    ).not.toHaveProperty('attempt');
  });

  it('恢复没有旧结果的单卡错误时回到空态', async () => {
    const state = createReplayStateStore();
    const updateCard = vi.fn().mockResolvedValue(undefined);
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '解释缓存边界',
          createdAt: 1,
          metadata: {
            review: {
              version: 2,
              status: 'error',
              inputHash: 'new-hash',
              inputCompleteness: 'question_only',
              intent: '',
              expectedCapabilities: [],
              reviewFocus: '',
              priority: 'medium',
            },
          },
        },
      ],
    });
    const workflow = new ReplayCardReviewWorkflow({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      updateCard,
    });

    await workflow.restore('session-1', 'card-1');

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({ metadata: {} })
    );
    expect(state.getViewState().cards[0]?.metadata?.review).toBeUndefined();
  });

  it('取消已结束请求留下的 generating 残留时只做本地终态清理', () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '解释 useMemo',
          createdAt: 1,
          metadata: {
            review: {
              version: 2,
              status: 'generating',
              inputHash: 'review-input-hash',
              inputCompleteness: 'with_candidate_answer',
            },
          },
        },
      ],
    });
    const cancelAiTask = vi.fn();
    const workflow = new ReplayCardReviewWorkflow({
      facade: { cancelAiTask } as unknown as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
    });

    workflow.cancel('session-1', 'card-1');

    expect(state.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'error',
      error: { code: 'generation_interrupted' },
    });
    expect(cancelAiTask).not.toHaveBeenCalled();
  });

  it('取消单卡复盘时不改变同一卡片其他 AI 任务的生成状态', () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '解释 useMemo',
          createdAt: 1,
          metadata: {
            review: {
              version: 2,
              status: 'generating',
              inputHash: 'review-input-hash',
              inputCompleteness: 'with_candidate_answer',
            },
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
        },
      ],
    });
    const workflow = new ReplayCardReviewWorkflow({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
    });

    workflow.cancel('session-1', 'card-1');

    const metadata = state.getViewState().cards[0]?.metadata;
    expect(metadata?.review).toMatchObject({
      status: 'error',
      error: { code: 'generation_interrupted' },
    });
    expect(metadata?.interviewerAssessment).toMatchObject({
      status: 'generating',
    });
    expect(metadata?.nextQuestionDraft).toMatchObject({ status: 'generating' });
  });

  it('请求会话与当前卡片会话不一致时不应误写错误状态', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-2',
          questionText: '另一个会话的问题',
          createdAt: 1,
          metadata: {
            review: {
              version: 2,
              status: 'generating',
              inputHash: 'session-2-hash',
              inputCompleteness: 'question_only',
            },
          },
        },
      ],
    });
    const generate = vi.fn().mockRejectedValue(new Error('provider failed'));
    const workflow = new ReplayCardReviewWorkflow({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      useCase: { generate } as never,
    });

    await expect(workflow.generate('session-1', 'card-1')).resolves.toBeUndefined();

    expect(generate).not.toHaveBeenCalled();
    expect(state.getViewState().errorMessage).toBeUndefined();
    expect(state.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'generating',
    });
  });

  it('同一卡片 ID 出现在多个会话时只把目标会话卡片交给用例', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-2',
          questionText: '另一个会话的问题',
          createdAt: 1,
          metadata: { foreignSessionMarker: 'session-2' },
        },
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '目标会话的问题',
          createdAt: 2,
          metadata: { candidateAnswerText: '实际回答' },
        },
      ],
    });
    // 中文：记录实际交给业务用例的卡片，验证会话边界没有被同 ID 卡片污染。
    let receivedCard: InterviewCard | undefined;
    const generate = vi.fn(async (input: { card: InterviewCard }) => {
      receivedCard = input.card;
      return {
        review: {
          version: 2,
          status: 'ready',
          inputHash: 'generated',
          inputCompleteness: 'question_only',
        },
        skipped: false,
      };
    });
    const workflow = new ReplayCardReviewWorkflow({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      useCase: { generate } as never,
    });

    await workflow.generate('session-1', 'card-1');

    expect(receivedCard?.interviewId).toBe('session-1');
    expect(receivedCard?.questionText).toBe('目标会话的问题');
    expect(receivedCard?.metadata).not.toHaveProperty('foreignSessionMarker');
  });

  it('活动卡片详情属于其他会话时不应污染目标卡片输入', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      selectedSessionId: 'session-1',
      activeCardDetail: {
        cardId: 'card-1',
        interviewId: 'session-2',
        summary: '会话 2 的错误详情',
      },
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '会话 1 的问题',
          createdAt: 1,
          metadata: { candidateAnswerText: '实际回答' },
        },
      ],
    });
    const getCardDetail = vi.fn().mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      summary: '会话 1 的正确详情',
      metadata: { candidateAnswerText: '实际回答' },
    });
    // 中文：记录交给复盘用例的完整卡片，确认详情读取使用目标会话。
    let receivedCard: InterviewCard | undefined;
    const workflow = new ReplayCardReviewWorkflow({
      facade: { getCardDetail } as unknown as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      useCase: {
        generate: vi.fn(async (input: { card: InterviewCard }) => {
          receivedCard = input.card;
          return { skipped: false };
        }),
      } as never,
    });

    await workflow.generate('session-1', 'card-1');

    expect(getCardDetail).toHaveBeenCalledWith('session-1', 'card-1');
    expect(receivedCard?.summary).toBe('会话 1 的正确详情');
  });
});

it('没有实际回答时不会复用旧复盘或调用复盘任务', async () => {
  const { resolveCardReviewInputHash } = await import('../../../review/reviewInput');
  const hash = await resolveCardReviewInputHash({ questionText: '问题', referenceAnswerText: '', candidateAnswerText: '' });
  const state = createReplayStateStore();
  state.setViewState({ selectedSessionId: 's1', cards: [{ cardId: 'q1', interviewId: 's1', questionText: '问题', createdAt: 1, metadata: { review: { version: 2, status: 'ready', inputHash: hash, inputCompleteness: 'question_only', intent: '旧结果', expectedCapabilities: [], reviewFocus: '', priority: 'low' } } }] });
  const generate = vi.fn();
  const workflow = new ReplayCardReviewWorkflow({ facade: {} as InterviewReplayFacade, logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }, state, useCase: { generate } as never });
  await expect(workflow.generate('s1', 'q1')).rejects.toThrow('candidate_answer_required');
  expect(generate).not.toHaveBeenCalled();
  expect(state.getViewState().cards[0]?.metadata?.review).toMatchObject({ status: 'ready', attempt: { status: 'error', error: { code: 'candidate_answer_required' } } });
});
