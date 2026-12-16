// replayState.effects centralizes replay hook side-effects.
import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useEffect,
  useRef,
} from 'react';

import type { InterviewMode } from 'renderer/application/domain/interviewMode/interviewModeTypes';
import { setLocalAudioBindingTarget } from 'renderer/application/runtime/bootstrap/localAudioBindingTarget';
import type {
  InterviewProductStatus,
  PendingQuestion,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';

import {
  appendSttFinalText,
  syncActiveReplayCard,
  syncBulkSelectionWithSessions,
} from './replaySubscription';

const isSamePendingQuestion = (
  left: PendingQuestion | undefined,
  right: PendingQuestion | undefined
): boolean => {
  if (!left || !right) {
    return left === right;
  }
  return (
    left.text === right.text &&
    left.source === right.source &&
    left.timestamp === right.timestamp
  );
};

type UseReplayStateEffectsInput = {
  runtimeService: {
    subscribe: (
      listener: (value: InterviewReplayViewState) => void
    ) => () => void;
    loadSessions: () => Promise<void>;
  };
  setViewState: (value: InterviewReplayViewState) => void;
  viewState: InterviewReplayViewState;
  activeCardId: string | null;
  interviewMode: InterviewMode;
  setActiveCardId: Dispatch<SetStateAction<string | null>>;
  /** 中文：动作层显式指定的卡片目标；等待卡片快照到达后再清除。 */
  requestedActiveCardIdRef: MutableRefObject<string | null | undefined>;
  pendingQuestionRuntime: PendingQuestion | undefined;
  setPendingQuestion: Dispatch<SetStateAction<PendingQuestion | undefined>>;
  setErrorStatus: (value: InterviewProductStatus | null) => void;
  isBulkMode: boolean;
  setSelectedSessionIds: Dispatch<SetStateAction<string[]>>;
  sttFinalText: string | null;
  lastFinalTextRef: { current: string | null };
  lastSttAppendSnapshotRef: { current: PendingQuestion | undefined };
};

export const useReplayStateEffects = (input: UseReplayStateEffectsInput) => {
  const {
    runtimeService,
    setViewState,
    viewState,
    activeCardId,
    interviewMode,
    setActiveCardId,
    requestedActiveCardIdRef,
    pendingQuestionRuntime,
    setPendingQuestion,
    setErrorStatus,
    isBulkMode,
    setSelectedSessionIds,
    sttFinalText,
    lastFinalTextRef,
    lastSttAppendSnapshotRef,
  } = input;

  useEffect(() => {
    const unsubscribe = runtimeService.subscribe(setViewState);
    void runtimeService.loadSessions();
    return () => unsubscribe();
  }, [runtimeService, setViewState]);

  const previousSessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    const previousSessionId = previousSessionIdRef.current;
    previousSessionIdRef.current = viewState.selectedSessionId;
    if (
      previousSessionId === null ||
      previousSessionId === viewState.selectedSessionId
    ) {
      return;
    }
    requestedActiveCardIdRef.current = undefined;
    setPendingQuestion(undefined);
    setErrorStatus(null);
  }, [viewState.selectedSessionId, setPendingQuestion, setErrorStatus]);

  useEffect(() => {
    appendSttFinalText({
      sttFinalText,
      lastFinalTextRef,
      lastSttAppendSnapshotRef,
      setPendingQuestion,
    });
  }, [
    sttFinalText,
    lastFinalTextRef,
    lastSttAppendSnapshotRef,
    setPendingQuestion,
  ]);

  useEffect(() => {
    setPendingQuestion(current => {
      if (isSamePendingQuestion(current, pendingQuestionRuntime)) {
        return current;
      }
      return pendingQuestionRuntime;
    });
  }, [pendingQuestionRuntime, setPendingQuestion]);

  useEffect(() => {
    // 复盘 UI 是 local 音频证据绑定目标的唯一事实来源。
    setLocalAudioBindingTarget({
      sessionId:
        viewState.selectedSessionId ?? viewState.selectedSession?.id ?? null,
      activeCardId,
      mode: interviewMode,
    });
    return () => {
      setLocalAudioBindingTarget({
        sessionId: null,
        activeCardId: null,
        mode: null,
      });
    };
  }, [
    activeCardId,
    interviewMode,
    viewState.selectedSessionId,
    viewState.selectedSession?.id,
  ]);

  useEffect(() => {
    syncActiveReplayCard({
      cards: viewState.cards,
      activeCardId,
      requestedActiveCardId: requestedActiveCardIdRef.current,
      setActiveCardId,
    });
    const requestedActiveCardId = requestedActiveCardIdRef.current;
    if (
      requestedActiveCardId === null ||
      (requestedActiveCardId !== undefined &&
        viewState.cards.some(card => card.cardId === requestedActiveCardId))
    ) {
      requestedActiveCardIdRef.current = undefined;
    }
  }, [activeCardId, viewState.cards, setActiveCardId]);

  useEffect(() => {
    syncBulkSelectionWithSessions({
      isBulkMode,
      sessionIds: viewState.sessions.map(session => session.id),
      setSelectedSessionIds,
    });
  }, [isBulkMode, viewState.sessions, setSelectedSessionIds]);
};
