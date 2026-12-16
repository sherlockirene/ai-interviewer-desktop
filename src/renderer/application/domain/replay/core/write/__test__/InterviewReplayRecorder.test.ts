import { describe, expect, it, vi } from 'vitest';

import { InterviewReplayRecorder } from '../InterviewReplayRecorder';
import { createReplayCardFromInput } from '../replayWriteModel';

describe('InterviewReplayRecorder', () => {
  it('creates a complete next-question card with one upsert', async () => {
    const input = {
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
      },
    };
    const facade = {
      upsertCard: vi.fn().mockResolvedValue(input),
    };

    const created = await createReplayCardFromInput(
      {
        facade: facade as never,
        logger: {
          debug: vi.fn(),
          info: vi.fn(),
          warn: vi.fn(),
          error: vi.fn(),
        },
        state: { setViewState: vi.fn() } as never,
      },
      input
    );

    expect(created).toEqual(input);
    expect(facade.upsertCard).toHaveBeenCalledTimes(1);
    expect(facade.upsertCard).toHaveBeenCalledWith(input);
  });

  it('replaces the same deterministic card in local state on retry', async () => {
    const input = {
      cardId: 'next-next-card-1-100',
      interviewId: 'session-1',
      questionText: '下一题',
      createdAt: 100,
    };
    const facade = { upsertCard: vi.fn().mockResolvedValue(input) };
    let viewState = { cards: [input] };
    const state = {
      setViewState: vi.fn(
        (update: (previous: typeof viewState) => typeof viewState) => {
          viewState = update(viewState);
        }
      ),
    };

    await createReplayCardFromInput(
      {
        facade: facade as never,
        logger: {
          debug: vi.fn(),
          info: vi.fn(),
          warn: vi.fn(),
          error: vi.fn(),
        },
        state: state as never,
      },
      input
    );

    expect(viewState.cards).toEqual([input]);
  });


  it('persists reasoning when recording replay card', async () => {
    const facade = {
      upsertSession: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      upsertCard: vi.fn().mockResolvedValue(undefined),
    };
    const recorder = new InterviewReplayRecorder({
      facade: facade as never,
      now: () => 1000,
    });

    await recorder.recordCard({
      cardId: 'card-1',
      questionText: 'Q1',
      createdAt: 100,
      answer: {
        summary: 'Summary',
        keyPoints: [],
        explanation: '',
        reasoning: 'Reasoning text',
        memorySearchStatus: 'degraded',
      },
    });

    expect(facade.upsertCard).toHaveBeenCalledWith(
      expect.objectContaining({
        cardId: 'card-1',
        reasoning: 'Reasoning text',
        metadata: { memorySearchStatus: 'degraded' },
      })
    );
  });

  it('将本题上下文用量保存到卡片元数据', async () => {
    const facade = { upsertSession: vi.fn(), updateSession: vi.fn(), upsertCard: vi.fn() };
    const recorder = new InterviewReplayRecorder({ facade: facade as never, now: () => 1000 });
    const contextUsage = { interviewContext: true, shortTermTurns: 2, knowledgeChunks: 3, details: { shortTerm: [{ question: '前题', answer: '前答' }], knowledge: [{ content: '资料', source: '文档' }] }, estimatedTokens: { system: 10, question: 5, interview: 20, shortTerm: 30, knowledge: 40 } };
    await recorder.recordCard({ cardId: 'card-1', questionText: 'Q', createdAt: 100, answer: { summary: 'A', keyPoints: [], explanation: '', contextUsage } });
    expect(facade.upsertCard).toHaveBeenCalledWith(expect.objectContaining({ metadata: { contextUsage } }));
  });

  it('writes structured answer fields without requiring answerText', async () => {
    const facade = {
      upsertSession: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      upsertCard: vi.fn().mockResolvedValue(undefined),
    };
    const recorder = new InterviewReplayRecorder({
      facade: facade as never,
      now: () => 1000,
    });

    await recorder.recordCard({
      cardId: 'card-2',
      questionText: 'Q2',
      createdAt: 101,
      answer: {
        summary: 'Structured summary',
        keyPoints: ['Point A'],
        explanation: 'Structured explanation',
      },
    });

    expect(facade.upsertCard).toHaveBeenCalledWith(
      expect.objectContaining({
        cardId: 'card-2',
        summary: 'Structured summary',
        keyPoints: ['Point A'],
        explanation: 'Structured explanation',
      })
    );
    const input = facade.upsertCard.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(input).not.toHaveProperty('answerText');
  });

  it('persists inputImages when recording replay card with multimodal question', async () => {
    const facade = {
      upsertSession: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      upsertCard: vi.fn().mockResolvedValue(undefined),
    };
    const recorder = new InterviewReplayRecorder({
      facade: facade as never,
      now: () => 1000,
    });

    await recorder.recordCard({
      cardId: 'card-3',
      questionText: 'Q3',
      createdAt: 102,
      answer: {
        summary: 'Summary',
        keyPoints: [],
        explanation: 'Answer',
      },
      inputImages: [
        'app://screenshots/session-1/shot-1.png',
        'app://screenshots/session-1/shot-2.png',
      ],
    });

    expect(facade.upsertCard).toHaveBeenCalledWith(
      expect.objectContaining({
        cardId: 'card-3',
        inputImages: [
          'app://screenshots/session-1/shot-1.png',
          'app://screenshots/session-1/shot-2.png',
        ],
      })
    );
  });

  it('persists partial answer status metadata when recording replay card', async () => {
    const facade = {
      upsertSession: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      upsertCard: vi.fn().mockResolvedValue(undefined),
    };
    const recorder = new InterviewReplayRecorder({
      facade: facade as never,
      now: () => 1000,
    });

    await recorder.recordCard({
      cardId: 'card-4',
      questionText: 'Q4',
      createdAt: 103,
      answerStatus: 'partial',
      answer: {
        summary: 'Partial summary',
        keyPoints: [],
        explanation: '',
      },
    });

    expect(facade.upsertCard).toHaveBeenCalledWith(
      expect.objectContaining({
        cardId: 'card-4',
        metadata: { answerStatus: 'partial' },
      })
    );
  });

  it('forwards the AI commit context to the single card write', async () => {
    const facade = {
      upsertSession: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      upsertCard: vi.fn().mockResolvedValue(undefined),
    };
    const recorder = new InterviewReplayRecorder({
      facade: facade as never,
      now: () => 1000,
    });
    const commitContext = {
      scopeKey: 'qa:card-5',
      requestVersion: 2,
    };
    const recordCard = recorder.recordCard.bind(recorder) as unknown as (
      input: Record<string, unknown>
    ) => Promise<void>;

    await recordCard({
      cardId: 'card-5',
      questionText: 'Q5',
      createdAt: 104,
      commitContext,
      answer: {
        summary: 'Summary',
        keyPoints: [],
        explanation: '',
      },
    });

    expect(facade.upsertCard).toHaveBeenCalledWith(
      expect.objectContaining({ cardId: 'card-5' }),
      commitContext
    );
    expect(facade.updateSession).toHaveBeenCalledOnce();
    expect(facade.updateSession).toHaveBeenCalledWith(
      expect.any(String),
      { endedAt: 1000 },
      commitContext
    );
  });
});
