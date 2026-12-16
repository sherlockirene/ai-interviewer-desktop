// ReplayMutationCoordinator 的公开边界测试。

import { describe, expect, it, vi } from 'vitest';

import * as replayCore from '../../index';
import { createReplayStateStore } from '../../read/interviewReplayState';
import { ReplayMutationCoordinator } from '../ReplayMutationCoordinator';
import type { InterviewCard } from 'shared/interview-replay/types';

const createCoordinator = (
  /** 持久化卡片补丁的测试替身。 */
  persistCardUpdate = vi.fn().mockResolvedValue(undefined),
  /** 需要覆盖的回放 facade 方法。 */
  facadeOverrides: Record<string, unknown> = {},
  /** 读取目标卡片的测试替身。 */
  getCard = vi.fn()
) => {
  const state = createReplayStateStore();
  return {
    state,
    coordinator: new ReplayMutationCoordinator({
      facade: {
        listFullCardsForExport: vi.fn().mockResolvedValue([]),
        getSession: vi.fn().mockResolvedValue(null),
        ...facadeOverrides,
      } as never,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      } as never,
      state,
      persistSessionUpdate: vi.fn().mockResolvedValue(undefined),
      persistCardUpdate,
      getCard,
      markInterviewerSessionReviewStale: vi.fn().mockResolvedValue(undefined),
      markCandidateSessionReviewStale: vi.fn().mockResolvedValue(undefined),
    }),
    persistCardUpdate,
  };
};

describe('ReplayMutationCoordinator', () => {
  it('从 replay core 暴露更新与 stale 传播协调器', () => {
    expect(
      (replayCore as Record<string, unknown>).ReplayMutationCoordinator
    ).toBeTypeOf('function');
  });

  it('持久化卡片补丁只合并到目标会话，避免同 cardId 串写', async () => {
    const { state, coordinator } = createCoordinator();
    state.setViewState({
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-a',
          questionText: '会话 A 的问题',
          createdAt: 1,
        },
        {
          cardId: 'card-1',
          interviewId: 'session-b',
          questionText: '会话 B 的问题',
          createdAt: 2,
        },
      ],
    });

    await coordinator.persistCardUpdate('session-b', 'card-1', {
      summary: '只属于会话 B 的摘要',
    });

    const cards = state.getViewState().cards;
    expect(cards[0]).toMatchObject({
      interviewId: 'session-a',
      questionText: '会话 A 的问题',
    });
    expect(cards[0]).not.toHaveProperty('summary');
    expect(cards[1]).toMatchObject({
      interviewId: 'session-b',
      summary: '只属于会话 B 的摘要',
    });
  });

  it('活动卡片详情属于其他会话时重新读取目标会话详情', async () => {
    const getCardDetail = vi.fn().mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-b',
      summary: '会话 B 的详情',
    });
    const { state, coordinator } = createCoordinator(
      vi.fn().mockResolvedValue(undefined),
      { getCardDetail }
    );
    const sessionBCard = {
      cardId: 'card-1',
      interviewId: 'session-b',
      questionText: '会话 B 的问题',
      createdAt: 2,
    };
    state.setViewState({
      activeCardDetail: {
        cardId: 'card-1',
        interviewId: 'session-a',
        summary: '会话 A 的详情',
      },
    });
    const resolved = await coordinator.resolveReviewCard(
      'session-b',
      sessionBCard
    );

    expect(getCardDetail).toHaveBeenCalledWith('session-b', 'card-1');
    expect(resolved.summary).toBe('会话 B 的详情');
  });

  it('QA 部分结果写回时保留同卡片单卡复盘的生成态', async () => {
    const card: InterviewCard = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释缓存边界',
      summary: '旧参考答案',
      keyPoints: ['旧要点'],
      explanation: '旧解释',
      createdAt: 1,
      metadata: {
        review: {
          version: 2,
          status: 'generating',
          inputHash: 'old-review-input',
          inputCompleteness: 'with_reference',
        },
      },
    };
    const getCard = vi.fn().mockReturnValue(card);
    const { state, coordinator } = createCoordinator(
      vi.fn().mockResolvedValue(undefined),
      {},
      getCard
    );
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [card],
    });

    await coordinator.updateCard('session-1', 'card-1', {
      summary: 'QA 部分摘要',
      keyPoints: ['QA 部分要点'],
      explanation: 'QA 部分解释',
      metadata: { answerStatus: 'partial' },
    });

    expect(getCard).toHaveBeenCalledWith('session-1', 'card-1');
    expect(state.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'generating',
    });
  });

  it('页面切换后仍按目标会话读取卡片并传播复盘失效', async () => {
    const targetCard: InterviewCard = {
      cardId: 'card-1',
      interviewId: 'session-started',
      questionText: '目标会话的问题',
      summary: '旧参考答案',
      keyPoints: ['旧要点'],
      explanation: '旧解释',
      createdAt: 1,
      metadata: {
        review: {
          version: 2,
          status: 'ready',
          inputHash: 'old-review-input',
          inputCompleteness: 'with_reference',
          result: {},
        },
      },
    };
    const persistCardUpdate = vi.fn().mockResolvedValue(undefined);
    const { coordinator } = createCoordinator(
      persistCardUpdate,
      {
        listFullCardsForExport: vi.fn().mockResolvedValue([targetCard]),
      },
      vi.fn()
    );

    await coordinator.updateCard('session-started', 'card-1', {
      summary: '新的参考答案',
    });

    expect(persistCardUpdate).toHaveBeenCalledWith(
      'session-started',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({ status: 'stale' }),
        }),
      }),
      undefined
    );
  });
});
