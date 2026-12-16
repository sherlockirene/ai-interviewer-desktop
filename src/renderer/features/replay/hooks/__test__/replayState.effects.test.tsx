// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useRef, useState } from 'react';

import type { InterviewReplayViewState } from
  'renderer/application/types/InterviewReplayTypes';
import {
  getLocalAudioBindingTarget,
  resetLocalAudioBindingTargetForTests,
} from 'renderer/application/runtime/bootstrap/localAudioBindingTarget';
import { useReplayStateEffects } from '../replayState.effects';

const createViewState = (
  selectedSessionId: string | null
): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId,
  selectedSession: null,
  cards: [],
  cardsStatus: 'ready',
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  resetLocalAudioBindingTargetForTests();
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('useReplayStateEffects', () => {
  it('does not clear replay ai/error maps when the selected session changes', async () => {
    const runtimeService = {
      subscribe: vi.fn(() => () => undefined),
      loadSessions: vi.fn().mockResolvedValue(undefined),
    };
    const setPendingQuestion = vi.fn();
    const setErrorStatus = vi.fn();
    let updateViewState: ((next: InterviewReplayViewState) => void) | null =
      null;

    function Probe() {
      const [viewState, setViewState] = useState(createViewState('session-1'));
      /** 中文：模拟动作层等待卡片快照的显式目标引用。 */
      const requestedActiveCardIdRef = useRef<string | null | undefined>(
        undefined
      );
      updateViewState = setViewState;

      useReplayStateEffects({
        runtimeService,
        setViewState,
        viewState,
        activeCardId: null,
        interviewMode: 'interviewee',
        setActiveCardId: vi.fn(),
        requestedActiveCardIdRef,
        pendingQuestionRuntime: undefined,
        setPendingQuestion,
        setErrorStatus,
        isBulkMode: false,
        setSelectedSessionIds: vi.fn(),
        sttFinalText: null,
        lastFinalTextRef: { current: null },
        lastSttAppendSnapshotRef: { current: undefined },
      });

      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Probe />);
    });

    await act(async () => {
      updateViewState?.(createViewState('session-2'));
    });

    expect(setPendingQuestion).toHaveBeenCalledWith(undefined);
    expect(setErrorStatus).toHaveBeenCalledWith(null);
  });

  it('publishes the active replay card as local audio binding target', async () => {
    const runtimeService = {
      subscribe: vi.fn(() => () => undefined),
      loadSessions: vi.fn().mockResolvedValue(undefined),
    };

    function Probe() {
      const [viewState, setViewState] = useState(createViewState('session-1'));
      /** 中文：模拟动作层等待卡片快照的显式目标引用。 */
      const requestedActiveCardIdRef = useRef<string | null | undefined>(
        undefined
      );

      useReplayStateEffects({
        runtimeService,
        setViewState,
        viewState,
        activeCardId: 'card-2',
        interviewMode: 'interviewer',
        setActiveCardId: vi.fn(),
        requestedActiveCardIdRef,
        pendingQuestionRuntime: undefined,
        setPendingQuestion: vi.fn(),
        setErrorStatus: vi.fn(),
        isBulkMode: false,
        setSelectedSessionIds: vi.fn(),
        sttFinalText: null,
        lastFinalTextRef: { current: null },
        lastSttAppendSnapshotRef: { current: undefined },
      });

      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Probe />);
    });

    expect(getLocalAudioBindingTarget()).toEqual({
      sessionId: 'session-1',
      activeCardId: 'card-2',
      mode: 'interviewer',
    });
  });
});
