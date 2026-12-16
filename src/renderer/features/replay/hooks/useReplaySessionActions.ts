// useReplaySessionActions owns session-list and session-data interactions.

import { useCallback, useRef, useState } from 'react';

import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import type { InterviewSessionUpdate } from 'shared/interview-replay/types';
import type { InterviewMode } from 'renderer/application/domain/interviewMode/interviewModeTypes';
import { getInterviewSessionKind } from 'renderer/application/domain/interviewMode/interviewSessionKind';
import { confirmReplayDelete, updateSelectedSession } from './replayCommands';
import {
  cancelDeleteSessions,
  clearSelection,
  closeSessionMenu,
  openSessionMenu,
  requestDeleteSessions,
  selectAllSessions,
  toggleBulkMode,
  toggleSessionSelection,
} from './replaySelectionState';

export type UseReplaySessionActionsInput = {
  runtimeService: InterviewReplayService;
  viewState: InterviewReplayViewState;
  /** 当前视角决定批量操作可选择的会话范围。 */
  interviewMode: InterviewMode;
};

/** 会话列表、会话编辑和分页动作的唯一组合边界。 */
export const useReplaySessionActions = ({
  runtimeService,
  viewState,
  interviewMode,
}: UseReplaySessionActionsInput) => {
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[]>([]);
  const [openMenuSessionId, setOpenMenuSessionId] = useState<string | null>(
    null
  );
  /** 同一次创建期间复用请求，避免重复点击产生多个空会话。 */
  const pendingMockSession = useRef<Promise<string | null> | null>(null);

  const onSelectSession = useCallback(
    (sessionId: string) => {
      setOpenMenuSessionId(null);
      void runtimeService.selectSession(sessionId);
    },
    [runtimeService]
  );

  const onCreateSession = useCallback(async (): Promise<string | null> => {
    const created = await runtimeService.createSession();
    return created?.id ?? null;
  }, [runtimeService]);

  /** 创建带模拟来源标记的面试会话。 */
  const onCreateMockSession = useCallback((): Promise<string | null> => {
    if (pendingMockSession.current) return pendingMockSession.current;
    const request = runtimeService
      .createSession({ metadata: { kind: 'mock' } })
      .then(created => created?.id ?? null);
    pendingMockSession.current = request;
    void request
      .finally(() => {
        if (pendingMockSession.current === request)
          pendingMockSession.current = null;
      })
      .catch(() => undefined);
    return request;
  }, [runtimeService]);

  /** 返回主页只取消当前会话选择，不创建会话。 */
  const onReturnHome = useCallback(() => {
    runtimeService.deselectSession();
  }, [runtimeService]);

  const onExportSession = useCallback(() => {
    void runtimeService.exportSelectedSessionToMemory();
  }, [runtimeService]);

  const onSessionQueryChange = useCallback(
    (value: string) => {
      void runtimeService.setSessionQuery(value);
    },
    [runtimeService]
  );

  const onCardQueryChange = useCallback(
    (value: string) => {
      void runtimeService.setCardQuery(value);
    },
    [runtimeService]
  );

  const onUpdateSession = useCallback(
    (patch: InterviewSessionUpdate) =>
      updateSelectedSession({
        runtimeService,
        patch,
      }),
    [runtimeService]
  );

  const onUpdateSessionById = useCallback(
    (sessionId: string, patch: InterviewSessionUpdate) =>
      runtimeService.updateSession(sessionId, patch),
    [runtimeService]
  );

  const onToggleBulkMode = useCallback(() => {
    toggleBulkMode({
      setIsBulkMode,
      setSelectedSessionIds,
      setPendingDeleteIds,
      setOpenMenuSessionId,
    });
  }, []);

  const onToggleSessionSelection = useCallback((sessionId: string) => {
    toggleSessionSelection({
      sessionId,
      setSelectedSessionIds,
    });
  }, []);

  const onSelectAllSessions = useCallback(() => {
    selectAllSessions({
      sessionIds: viewState.sessions.filter(session => interviewMode !== 'interviewer' || getInterviewSessionKind(session.metadata) === 'live').map(session => session.id),
      setSelectedSessionIds,
    });
  }, [viewState.sessions, interviewMode]);

  const onClearSelection = useCallback(() => {
    clearSelection({
      setSelectedSessionIds,
    });
  }, []);

  const onOpenMenu = useCallback((sessionId: string) => {
    openSessionMenu({
      sessionId,
      setOpenMenuSessionId,
    });
  }, []);

  const onCloseMenu = useCallback(() => {
    closeSessionMenu({
      setOpenMenuSessionId,
    });
  }, []);

  const onRequestDelete = useCallback((sessionIds: string[]) => {
    requestDeleteSessions({
      sessionIds,
      setPendingDeleteIds,
      setOpenMenuSessionId,
    });
  }, []);

  const onCancelDelete = useCallback(() => {
    cancelDeleteSessions({
      setPendingDeleteIds,
      setOpenMenuSessionId,
    });
  }, []);

  const onConfirmDelete = useCallback(() => {
    confirmReplayDelete({
      pendingDeleteIds,
      runtimeService,
      setPendingDeleteIds,
      setSelectedSessionIds,
      setIsBulkMode,
      setOpenMenuSessionId,
    });
  }, [pendingDeleteIds, runtimeService]);

  const onUpdateCandidateAnswer = useCallback(
    (cardId: string, text: string) => {
      const sessionId = runtimeService.getViewState().selectedSessionId;
      if (!sessionId) {
        return Promise.resolve();
      }
      return runtimeService.updateCandidateAnswer(sessionId, cardId, text);
    },
    [runtimeService]
  );

  /** 为明确所属的会话保存回答，避免切换会话后的迟到保存串写。 */
  const onUpdateCandidateAnswerForSession = useCallback(
    (
      /** 题卡所属会话。 */ sessionId: string,
      /** 需要更新的题卡。 */ cardId: string,
      /** 用户回答内容。 */ text: string
    ) =>
      runtimeService.updateCandidateAnswer(sessionId, cardId, text),
    [runtimeService]
  );

  const onLoadMoreCards = useCallback(() => {
    void runtimeService.loadMoreCards();
  }, [runtimeService]);

  const onLoadMoreSessions = useCallback(() => {
    void runtimeService.loadMoreSessions();
  }, [runtimeService]);

  const onRetryLoadSessions = useCallback(() => {
    void runtimeService.loadSessions();
  }, [runtimeService]);

  return {
    isBulkMode,
    selectedSessionIds,
    pendingDeleteIds,
    openMenuSessionId,
    setSelectedSessionIds,
    onSelectSession,
    onCreateSession,
    onCreateMockSession,
    onReturnHome,
    onExportSession,
    onSessionQueryChange,
    onCardQueryChange,
    onUpdateSession,
    onUpdateSessionById,
    onToggleBulkMode,
    onToggleSessionSelection,
    onSelectAllSessions,
    onClearSelection,
    onOpenMenu,
    onCloseMenu,
    onRequestDelete,
    onConfirmDelete,
    onCancelDelete,
    onUpdateCandidateAnswer,
    onUpdateCandidateAnswerForSession,
    onLoadMoreCards,
    onLoadMoreSessions,
    onRetryLoadSessions,
  };
};
