import { describe, expect, it, vi } from 'vitest';
import type { Logger } from 'lib/logger/Logger';
import type { InterviewReplayFacade } from
  'renderer/facade/domain/InterviewReplayFacade';

import { createReplayStateStore } from '../../../core/read/interviewReplayState';
import { createCardFromInput, updateCard } from '../replayCrud.write';

const createDeps = (
  /** 模拟底层卡片更新结果；用于验证失败是否完整向上传播。 */
  updateCardImpl: InterviewReplayFacade['updateCard']
) => ({
  facade: { updateCard: updateCardImpl } as InterviewReplayFacade,
  logger: { warn: vi.fn() } as unknown as Logger,
  state: createReplayStateStore(),
});

describe('replayCrud.write updateCard', () => {
  it('rejects when persistence returns null', async () => {
    const deps = createDeps(vi.fn().mockResolvedValue(null));

    await expect(
      updateCard({
        ...deps,
        interviewId: 'session-1',
        cardId: 'card-1',
        patch: { answerText: '候选人回答' },
      })
    ).rejects.toThrow('Failed to update interview card.');
  });

  it('rejects when persistence throws', async () => {
    const error = new Error('database unavailable');
    const deps = createDeps(vi.fn().mockRejectedValue(error));

    await expect(
      updateCard({
        ...deps,
        interviewId: 'session-1',
        cardId: 'card-1',
        patch: { answerText: '候选人回答' },
      })
    ).rejects.toBe(error);
  });

  it('只替换目标会话的同名卡片，避免本地列表跨会话串写', async () => {
    const updated = {
      cardId: 'card-1',
      interviewId: 'session-2',
      questionText: '会话 2 的新问题',
      createdAt: 2,
    };
    const deps = createDeps(vi.fn().mockResolvedValue(updated));
    deps.state.setViewState({
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '会话 1 的问题',
          createdAt: 1,
        },
        {
          cardId: 'card-1',
          interviewId: 'session-2',
          questionText: '会话 2 的旧问题',
          createdAt: 2,
        },
      ],
    });

    await updateCard({
      ...deps,
      interviewId: 'session-2',
      cardId: 'card-1',
      patch: { questionText: '会话 2 的新问题' },
    });

    expect(deps.state.getViewState().cards).toEqual([
      expect.objectContaining({
        interviewId: 'session-1',
        questionText: '会话 1 的问题',
      }),
      updated,
    ]);
  });

  it('持久化返回整张卡片时保留本地正在运行的复盘状态', async () => {
    const updated = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释缓存边界',
      summary: 'QA 部分摘要',
      keyPoints: ['QA 部分要点'],
      explanation: 'QA 部分解释',
      createdAt: 1,
      metadata: { answerStatus: 'partial' },
    };
    const deps = createDeps(vi.fn().mockResolvedValue(updated));
    deps.state.setViewState({
      cards: [
        {
          ...updated,
          summary: '旧参考答案',
          keyPoints: ['旧要点'],
          explanation: '旧解释',
          metadata: {
            review: {
              version: 2,
              status: 'generating',
              inputHash: 'review-input',
              inputCompleteness: 'with_reference',
            },
          },
        },
      ],
    });

    await updateCard({
      ...deps,
      interviewId: 'session-1',
      cardId: 'card-1',
      patch: { summary: 'QA 部分摘要' },
    });

    expect(deps.state.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'generating',
    });
  });

  it('创建卡片时只替换目标会话的同名卡片', async () => {
    const created = {
      cardId: 'card-1',
      interviewId: 'session-2',
      questionText: '会话 2 的新问题',
      createdAt: 2,
    };
    const deps = createDeps(vi.fn());
    deps.facade.upsertCard = vi.fn().mockResolvedValue(created);
    deps.state.setViewState({
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '会话 1 的问题',
          createdAt: 1,
        },
        {
          cardId: 'card-1',
          interviewId: 'session-2',
          questionText: '会话 2 的旧问题',
          createdAt: 2,
        },
      ],
    });

    await createCardFromInput({
      ...deps,
      input: created,
    });

    expect(deps.state.getViewState().cards).toEqual([
      expect.objectContaining({
        interviewId: 'session-1',
        questionText: '会话 1 的问题',
      }),
      created,
    ]);
  });
});
