import { describe, expect, it, vi } from 'vitest';

import { NextQuestionConfirmationService } from '../NextQuestionConfirmationService';

const sourceCard = {
  cardId: 'card-1',
  interviewId: 'session-1',
  questionText: '原问题',
  createdAt: 1,
  metadata: {
    candidateAnswerText: '实际回答',
    nextQuestionDraft: {
      draftId: 'next-card-1-100',
      status: 'ready' as const,
      sourceCardId: 'card-1',
      questionText: '下一题',
      referenceAnswer: {
        summary: '摘要',
        keyPoints: ['要点'],
        explanation: '解释',
      },
      rationale: '继续验证异常处理。',
      evaluationFocus: ['风险识别', '恢复策略'],
      difficulty: 'advanced' as const,
      createdAt: 100,
      updatedAt: 100,
    },
  },
};

describe('NextQuestionConfirmationService', () => {
  it('creates question, reference answer and source metadata in one write', async () => {
    const createCardFromInput = vi.fn(async input => input);
    const confirmSourceDraft = vi.fn().mockResolvedValue(undefined);
    const service = new NextQuestionConfirmationService({
      getCardById: vi.fn().mockResolvedValue(undefined),
      createCardFromInput,
      confirmSourceDraft,
    });

    const created = await service.confirm({
      sessionId: 'session-1',
      sourceCard,
    });

    expect(created?.cardId).toBe('next-next-card-1-100');
    expect(createCardFromInput).toHaveBeenCalledTimes(1);
    expect(createCardFromInput).toHaveBeenCalledWith({
      cardId: 'next-next-card-1-100',
      interviewId: 'session-1',
      questionText: '下一题',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      createdAt: 100,
      metadata: {
        sourceDraftId: 'next-card-1-100',
        sourceCardId: 'card-1',
        rationale: '继续验证异常处理。',
        evaluationFocus: ['风险识别', '恢复策略'],
        difficulty: 'advanced',
      },
    });
    expect(confirmSourceDraft).toHaveBeenCalledWith(
      'session-1',
      sourceCard,
      expect.objectContaining({ cardId: 'next-next-card-1-100' })
    );
  });

  it('reuses the deterministic card ID after source cleanup failed', async () => {
    const createCardFromInput = vi.fn(async input => input);
    const confirmSourceDraft = vi
      .fn()
      .mockRejectedValueOnce(new Error('write failed'))
      .mockResolvedValueOnce(undefined);
    const service = new NextQuestionConfirmationService({
      getCardById: vi.fn().mockResolvedValue(undefined),
      createCardFromInput,
      confirmSourceDraft,
    });

    await expect(
      service.confirm({ sessionId: 'session-1', sourceCard })
    ).rejects.toThrow('write failed');
    const retried = await service.confirm({
      sessionId: 'session-1',
      sourceCard,
    });

    expect(retried?.cardId).toBe('next-next-card-1-100');
    expect(createCardFromInput).toHaveBeenCalledTimes(2);
    expect(
      new Set(
        createCardFromInput.mock.calls.map(([input]) => input.cardId)
      )
    ).toEqual(new Set(['next-next-card-1-100']));
  });

  it('recreates the deterministic card from a confirmed draft after its target was deleted', async () => {
    const createCardFromInput = vi.fn(async input => input);
    const confirmSourceDraft = vi.fn().mockResolvedValue(undefined);
    const service = new NextQuestionConfirmationService({
      getCardById: vi.fn().mockResolvedValue(undefined),
      createCardFromInput,
      confirmSourceDraft,
    });
    const confirmedSourceCard = {
      ...sourceCard,
      metadata: {
        candidateAnswerText: '实际回答',
        nextQuestionDraft: {
          ...sourceCard.metadata.nextQuestionDraft,
          status: 'confirmed' as const,
          confirmedCardId: 'next-next-card-1-100',
        },
      },
    };

    const recreated = await service.confirm({
      sessionId: 'session-1',
      sourceCard: confirmedSourceCard,
    });

    expect(recreated?.cardId).toBe('next-next-card-1-100');
    expect(createCardFromInput).toHaveBeenCalledTimes(1);
    expect(confirmSourceDraft).toHaveBeenCalledWith(
      'session-1',
      confirmedSourceCard,
      expect.objectContaining({ cardId: 'next-next-card-1-100' })
    );
  });
});

it('来源回答清空后不能确认旧的下一题草稿', async () => {
  const createCardFromInput = vi.fn();
  const service = new NextQuestionConfirmationService({ getCardById: vi.fn(), createCardFromInput, confirmSourceDraft: vi.fn() });
  await expect(service.confirm({ sessionId: 'session-1', sourceCard: { ...sourceCard, metadata: { ...sourceCard.metadata, candidateAnswerText: '  ' } } })).rejects.toThrow('candidate_answer_required');
  expect(createCardFromInput).not.toHaveBeenCalled();
});

it('确认追问时保存来源方向和连续追问次数', async () => {
  const createCardFromInput = vi.fn(async input => input);
  const service = new NextQuestionConfirmationService({ getCardById: vi.fn(), createCardFromInput, confirmSourceDraft: vi.fn() });
  const source = { ...sourceCard, metadata: { ...sourceCard.metadata, questionStrategy: { version: 1, consecutiveFollowUps: 1 }, nextQuestionDraft: { ...sourceCard.metadata.nextQuestionDraft, nextQuestionIntent: 'follow_up' as const, origin: 'ai_recommendation' as const } } };
  await service.confirm({ sessionId: 'session-1', sourceCard: source });
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ questionStrategy: expect.objectContaining({ direction: 'follow_up', consecutiveFollowUps: 2, sourceCardId: 'card-1' }) }) }));
});
