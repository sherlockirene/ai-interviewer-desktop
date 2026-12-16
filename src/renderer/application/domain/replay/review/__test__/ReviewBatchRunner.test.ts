import { describe, expect, it, vi } from 'vitest';

import { ReviewBatchRunner } from '../ReviewBatchRunner';

describe('ReviewBatchRunner', () => {
  it('checks missing audio text before card reviews and session review', async () => {
    const order: string[] = [];
    const completeMissingText = vi.fn(async ({ cardId }) => {
      order.push(`audio:${cardId}`);
    });
    const onAudioProgress = vi.fn();
    const generateCardReview = vi.fn(async ({ cardId }) => {
      order.push(`card:${cardId}`);
    });
    const generateSessionReview = vi.fn(async () => {
      order.push('session');
    });
    const runner = new ReviewBatchRunner({
      generateCardReview,
      generateSessionReview,
      shouldStop: () => false,
      completeMissingText,
      onAudioProgress,
    });

    await runner.runSessionReview({
      sessionId: 'session-1',
      audioCards: [{ cardId: 'card-1' }, { cardId: 'card-2' }],
      cards: [{ cardId: 'card-1' }, { cardId: 'card-2' }],
    });

    expect(generateCardReview.mock.calls.map(call => call[0].cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
    expect(generateSessionReview).toHaveBeenCalledWith({
      sessionId: 'session-1',
    });
    expect(completeMissingText.mock.calls.map(call => call[0].cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
    expect(onAudioProgress).toHaveBeenCalledTimes(2);
    expect(order).toEqual([
      'audio:card-1',
      'audio:card-2',
      'card:card-1',
      'card:card-2',
      'session',
    ]);
  });

  it('announces card processing before the first long-running card starts', async () => {
    const order: string[] = [];
    const runner = new ReviewBatchRunner({
      completeMissingText: vi.fn().mockResolvedValue(undefined),
      onCardPhaseStart: () => order.push('phase:cards'),
      generateCardReview: vi.fn(async () => {
        order.push('card:start');
      }),
      generateSessionReview: vi.fn().mockResolvedValue(undefined),
      shouldStop: () => false,
    } as unknown as ConstructorParameters<typeof ReviewBatchRunner>[0]);

    await runner.runSessionReview({
      sessionId: 'session-1',
      audioCards: [{ cardId: 'card-1' }],
      cards: [{ cardId: 'card-1' }],
    });

    expect(order.slice(0, 2)).toEqual(['phase:cards', 'card:start']);
  });

  it('stops before unstarted cards when cancellation is requested', async () => {
    let calls = 0;
    const generateCardReview = vi.fn().mockImplementation(async () => {
      calls += 1;
    });
    const runner = new ReviewBatchRunner({
      generateCardReview,
      generateSessionReview: vi.fn(),
      shouldStop: () => calls >= 1,
    });

    await runner.runSessionReview({
      sessionId: 'session-1',
      cards: [{ cardId: 'card-1' }, { cardId: 'card-2' }],
    });

    expect(generateCardReview).toHaveBeenCalledTimes(1);
  });

  it('resumes from card review without repeating audio completion', async () => {
    const completeMissingText = vi.fn().mockResolvedValue(undefined);
    const generateCardReview = vi.fn().mockResolvedValue(undefined);
    const generateSessionReview = vi.fn().mockResolvedValue(undefined);
    const runner = new ReviewBatchRunner({
      completeMissingText,
      generateCardReview,
      generateSessionReview,
      shouldStop: () => false,
    });

    await runner.runSessionReview({
      sessionId: 'session-1',
      startPhase: 'reviewing_cards',
      audioCards: [{ cardId: 'card-1' }],
      cards: [{ cardId: 'card-1' }],
    } as unknown as Parameters<typeof runner.runSessionReview>[0]);

    expect(completeMissingText).not.toHaveBeenCalled();
    expect(generateCardReview).toHaveBeenCalledOnce();
    expect(generateSessionReview).toHaveBeenCalledOnce();
  });

  it('resumes from session aggregation without repeating earlier stages', async () => {
    const completeMissingText = vi.fn().mockResolvedValue(undefined);
    const generateCardReview = vi.fn().mockResolvedValue(undefined);
    const generateSessionReview = vi.fn().mockResolvedValue(undefined);
    const runner = new ReviewBatchRunner({
      completeMissingText,
      generateCardReview,
      generateSessionReview,
      shouldStop: () => false,
    });

    await runner.runSessionReview({
      sessionId: 'session-1',
      startPhase: 'generating_session',
      audioCards: [{ cardId: 'card-1' }],
      cards: [{ cardId: 'card-1' }],
    } as unknown as Parameters<typeof runner.runSessionReview>[0]);

    expect(completeMissingText).not.toHaveBeenCalled();
    expect(generateCardReview).not.toHaveBeenCalled();
    expect(generateSessionReview).toHaveBeenCalledOnce();
  });

  it('把目标会话 ID 传给批处理的卡片和进度回调', async () => {
    const completeMissingText = vi.fn().mockResolvedValue(undefined);
    const generateCardReview = vi.fn().mockResolvedValue(undefined);
    const onAudioProgress = vi.fn();
    const onCardPhaseStart = vi.fn();
    const runner = new ReviewBatchRunner({
      completeMissingText,
      generateCardReview,
      generateSessionReview: vi.fn().mockResolvedValue(undefined),
      shouldStop: () => false,
      onAudioProgress,
      onCardPhaseStart,
    });

    await runner.runSessionReview({
      sessionId: 'session-1',
      audioCards: [{ cardId: 'card-1' }],
      cards: [{ cardId: 'card-1' }],
    });

    expect(completeMissingText).toHaveBeenCalledWith({
      cardId: 'card-1',
      sessionId: 'session-1',
    });
    expect(generateCardReview).toHaveBeenCalledWith({
      cardId: 'card-1',
      sessionId: 'session-1',
    });
    expect(onAudioProgress).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'session-1' })
    );
    expect(onCardPhaseStart).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'session-1' })
    );
  });

  it('流程身份失效后不再进入后续整轮回调', async () => {
    let current = true;
    const generateCardReview = vi.fn(async () => {
      // 中文：模拟新流程启动，使旧批处理在单卡阶段后失效。
      current = false;
    });
    const generateSessionReview = vi.fn().mockResolvedValue(undefined);
    const runner = new ReviewBatchRunner({
      generateCardReview,
      generateSessionReview,
      shouldStop: () => false,
    });

    await runner.runSessionReview({
      sessionId: 'session-1',
      cards: [{ cardId: 'card-1' }],
      isCurrent: () => current,
    });

    expect(generateCardReview).toHaveBeenCalledOnce();
    expect(generateSessionReview).not.toHaveBeenCalled();
  });
});
