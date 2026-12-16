// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { ReplayCardDetail } from 'shared/interview-replay/types';
import {
  createReplayCardDetailLoader,
  useReplayCardDetailLoader,
} from '../useReplayCardDetailLoader';

const createDetail = (cardId: string): ReplayCardDetail => ({
  cardId,
  interviewId: 'session-1',
  summary: cardId,
});

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
};

describe('useReplayCardDetailLoader', () => {
  it('delegates caching to the read boundary instead of retaining another five details', async () => {
    const loadDetail = vi.fn(async (_sessionId: string, cardId: string) => {
      return createDetail(cardId);
    });
    const loader = createReplayCardDetailLoader({ loadDetail });

    await loader.load('session-1', 'card-1');
    await loader.load('session-1', 'card-1');
    expect(loadDetail).toHaveBeenCalledTimes(2);
  });

  it('drops stale detail responses on rapid card switches', async () => {
    const deferredA = createDeferred<ReplayCardDetail | null>();
    const deferredB = createDeferred<ReplayCardDetail | null>();
    const loadDetail = vi.fn((_: string, cardId: string) => {
      return cardId === 'card-A' ? deferredA.promise : deferredB.promise;
    });

    const { result } = renderHook(() => useReplayCardDetailLoader({ loadDetail }));

    let first: Promise<ReplayCardDetail | null>;
    let second: Promise<ReplayCardDetail | null>;
    await act(async () => {
      first = result.current.load('session-1', 'card-A');
      second = result.current.load('session-1', 'card-B');
      deferredB.resolve(createDetail('card-B'));
      deferredA.resolve(createDetail('card-A'));
      await Promise.all([first, second]);
    });

    expect(result.current.activeDetail?.cardId).toBe('card-B');
    expect(result.current.status).toBe('ready');
  });

  it('aborts previous detail request when switching cards', async () => {
    const deferredA = createDeferred<ReplayCardDetail | null>();
    const deferredB = createDeferred<ReplayCardDetail | null>();
    const seenSignals: AbortSignal[] = [];
    const loadDetail = vi.fn(
      (_: string, cardId: string, signal?: AbortSignal) => {
        if (signal) {
          seenSignals.push(signal);
        }
        return cardId === 'card-A' ? deferredA.promise : deferredB.promise;
      }
    );

    const { result } = renderHook(() => useReplayCardDetailLoader({ loadDetail }));

    await act(async () => {
      const first = result.current.load('session-1', 'card-A');
      const second = result.current.load('session-1', 'card-B');
      deferredB.resolve(createDetail('card-B'));
      deferredA.resolve(createDetail('card-A'));
      await Promise.all([first, second]);
    });

    expect(seenSignals.length).toBe(2);
    expect(seenSignals[0]?.aborted).toBe(true);
    expect(seenSignals[1]?.aborted).toBe(false);
  });
});
