// @vitest-environment jsdom
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InterviewViewState } from
  'renderer/application/types/InterviewApplicationTypes';
import {
  type UseInterviewOverlayCardsResult,
  useInterviewOverlayCards,
} from '../useInterviewOverlayCards';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const baseViewState: InterviewViewState = {
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  cards: {
    all: [],
    activeCardId: null,
    totalCount: 0,
    hasMore: false,
  },
};

describe('useInterviewOverlayCards count derivation', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('does not let stale totalCount fall below the current card list length', async () => {
    const cards = Array.from({ length: 22 }, (_, index) => ({
      cardId: `card-${index + 1}`,
      questionText: `Q${index + 1}`,
      isActive: index === 21,
    }));
    const viewState: InterviewViewState = {
      ...baseViewState,
      cards: {
        all: cards,
        activeCardId: 'card-22',
        totalCount: 17,
        hasMore: false,
      },
    };
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };

    const Host = () => {
      const result = useInterviewOverlayCards({
        viewState,
        onUserAction: vi.fn(),
        aiState: viewState.ai,
      });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    expect(snapshot.current?.cardCount).toBe(22);
    expect(snapshot.current?.totalCount).toBe(22);
    expect(snapshot.current?.timelineItems.at(-1)?.absoluteIndex).toBe(22);
  });
});
