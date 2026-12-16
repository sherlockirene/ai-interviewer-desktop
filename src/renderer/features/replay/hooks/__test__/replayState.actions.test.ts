import { describe, expect, it, vi } from 'vitest';

import { syncActiveReplayCard } from '../replayState.actions';

describe('syncActiveReplayCard', () => {
  it('defaults to the latest card when no active card exists', () => {
    const setActiveCardId = vi.fn();

    syncActiveReplayCard({
      cards: [
        { cardId: 'card-1' },
        { cardId: 'card-2' },
        { cardId: 'card-3' },
      ],
      activeCardId: null,
      setActiveCardId,
    });

    expect(setActiveCardId).toHaveBeenCalledWith('card-3');
  });

  it('保留尚未进入卡片快照的显式目标，等待新卡片写入后再同步', () => {
    const setActiveCardId = vi.fn();

    syncActiveReplayCard({
      cards: [{ cardId: 'card-1' }],
      activeCardId: 'card-2',
      requestedActiveCardId: 'card-2',
      setActiveCardId,
    });

    expect(setActiveCardId).not.toHaveBeenCalled();

    syncActiveReplayCard({
      cards: [{ cardId: 'card-1' }, { cardId: 'card-2' }],
      activeCardId: 'card-1',
      requestedActiveCardId: 'card-2',
      setActiveCardId,
    });

    expect(setActiveCardId).toHaveBeenCalledWith('card-2');
  });
});
