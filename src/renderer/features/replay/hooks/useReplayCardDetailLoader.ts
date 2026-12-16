import { useCallback, useMemo, useRef, useState } from 'react';

import type { ReplayCardDetail } from 'shared/interview-replay/types';

export type ReplayCardDetailLoaderDeps = {
  loadDetail: (
    sessionId: string,
    cardId: string,
    signal?: AbortSignal
  ) => Promise<ReplayCardDetail | null>;
};

type ReplayCardDetailLoader = {
  load: (
    sessionId: string,
    cardId: string,
    signal?: AbortSignal
  ) => Promise<ReplayCardDetail | null>;
};

export const createReplayCardDetailLoader = (
  deps: ReplayCardDetailLoaderDeps
): ReplayCardDetailLoader => {
  let requestId = 0;

  const load = async (
    sessionId: string,
    cardId: string,
    signal?: AbortSignal
  ): Promise<ReplayCardDetail | null> => {
    const currentRequestId = ++requestId;
    if (signal?.aborted) {
      return null;
    }

    const detail = await deps.loadDetail(sessionId, cardId, signal);
    if (signal?.aborted) {
      return null;
    }
    if (currentRequestId !== requestId) {
      return null;
    }
    if (!detail) {
      return null;
    }

    return detail;
  };
  return { load };
};

export const useReplayCardDetailLoader = (deps: ReplayCardDetailLoaderDeps) => {
  const loader = useMemo(
    () => createReplayCardDetailLoader(deps),
    [deps.loadDetail]
  );
  const [activeDetail, setActiveDetail] = useState<ReplayCardDetail | null>(
    null
  );
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle'
  );
  const latestLoadIdRef = useRef(0);
  const activeControllerRef = useRef<AbortController | null>(null);

  const load = useCallback(
    async (
      sessionId: string,
      cardId: string
    ): Promise<ReplayCardDetail | null> => {
      activeControllerRef.current?.abort();
      const controller = new AbortController();
      activeControllerRef.current = controller;
      const currentLoadId = ++latestLoadIdRef.current;
      setStatus('loading');
      const detail = await loader.load(sessionId, cardId, controller.signal);
      if (currentLoadId !== latestLoadIdRef.current) {
        return null;
      }
      if (controller.signal.aborted) {
        return null;
      }
      setActiveDetail(detail);
      setStatus(detail ? 'ready' : 'error');
      return detail;
    },
    [loader]
  );

  const clearActiveDetail = useCallback(() => {
    activeControllerRef.current?.abort();
    activeControllerRef.current = null;
    latestLoadIdRef.current++;
    setActiveDetail(null);
    setStatus('idle');
  }, []);

  return {
    activeDetail,
    status,
    load,
    clearActiveDetail,
  };
};
