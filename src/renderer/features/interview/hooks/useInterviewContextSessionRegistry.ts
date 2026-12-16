// Session-scoped registry for interview-context UI state, overrides, and persistence.

import { useCallback, useEffect, useRef, useState } from 'react';

import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { InterviewContext } from 'shared/interview-context/types';
import type {
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';

import { mergeInterviewContextMetadata } from './interviewContextSessionHelpers';
import {
  createSessionUiState,
  type SessionUiState,
} from './interviewContextSessionState';

type UseInterviewContextSessionRegistryInput = {
  session: InterviewSession | null;
  onUpdateSession: (
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) => void | Promise<void>;
  onUpdateSessionById?: (
    sessionId: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) => void | Promise<void>;
};

/**
 * Stores per-session transient state and metadata snapshots needed by the controller.
 */
export const useInterviewContextSessionRegistry = ({
  session,
  onUpdateSession,
  onUpdateSessionById,
}: UseInterviewContextSessionRegistryInput) => {
  const [sessionUiStateMap, setSessionUiStateMap] = useState<
    Record<string, SessionUiState>
  >({});
  const [contextOverrideMap, setContextOverrideMap] = useState<
    Record<string, InterviewContext>
  >({});
  const sessionUiStateMapRef = useRef<Record<string, SessionUiState>>({});
  const metadataBySessionIdRef = useRef<Record<string, Record<string, unknown>>>(
    {}
  );
  const sessionSnapshotByIdRef = useRef<Record<string, InterviewSession>>({});
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!session?.id) {
      return;
    }

    metadataBySessionIdRef.current[session.id] = session.metadata;
    sessionSnapshotByIdRef.current[session.id] = session;
  }, [session, session?.id, session?.metadata]);

  const updateSessionUiState = useCallback(
    (
      sessionId: string,
      updater: (current: SessionUiState) => SessionUiState
    ) => {
      // 请求身份须立即生效，不能等待 React 批量提交界面状态。
      const previous = sessionUiStateMapRef.current;
      const current = previous[sessionId] ?? createSessionUiState();
      const nextState = {
        ...previous,
        [sessionId]: updater(current),
      };
      sessionUiStateMapRef.current = nextState;
      setSessionUiStateMap(nextState);
    },
    []
  );

  const applyContextOverride = useCallback(
    (sessionId: string, context: InterviewContext) => {
      setContextOverrideMap(previous => ({
        ...previous,
        [sessionId]: context,
      }));
    },
    []
  );

  const persistContext = useCallback(
    async (
      sessionId: string,
      context: InterviewContext,
      nextTitle?: string | null,
      /** 公共请求生命周期提交闸门；失效时不更新本地元数据快照。 */
      canCommit?: () => boolean,
      /** AI 结果写入时携带的版本身份；普通编辑不传入。 */
      commitContext?: AiTaskCommitContext
    ): Promise<boolean> => {
      if (canCommit && !canCommit()) {
        return false;
      }
      const baseMetadata = metadataBySessionIdRef.current[sessionId];
      const nextMetadata = mergeInterviewContextMetadata(baseMetadata, context);

      const patch: InterviewSessionUpdate = {
        metadata: nextMetadata,
      };
      if (nextTitle) {
        patch.title = nextTitle;
      }

      if (onUpdateSessionById) {
        try {
          await Promise.resolve(
            onUpdateSessionById(sessionId, patch, commitContext)
          );
          if (canCommit && !canCommit()) {
            return false;
          }
          metadataBySessionIdRef.current[sessionId] = nextMetadata;
          return true;
        } catch {
          return false;
        }
      }
      if (session?.id === sessionId) {
        try {
          await Promise.resolve(onUpdateSession(patch, commitContext));
          if (canCommit && !canCommit()) {
            return false;
          }
          metadataBySessionIdRef.current[sessionId] = nextMetadata;
          return true;
        } catch {
          return false;
        }
      }
      return false;
    },
    [onUpdateSession, onUpdateSessionById, session?.id]
  );

  const isCurrentRequest = useCallback(
    (
      sessionId: string,
      target: 'resume' | 'job',
      requestId: number
    ) => {
      const sessionUiState = sessionUiStateMapRef.current[sessionId];
      return target === 'resume'
        ? sessionUiState?.activeResumeRequestId === requestId
        : sessionUiState?.activeJobRequestId === requestId;
    },
    []
  );

  const nextRequestId = useCallback(() => {
    requestIdRef.current += 1;
    return requestIdRef.current;
  }, []);

  const getSessionSnapshot = useCallback(
    (sessionId: string) => sessionSnapshotByIdRef.current[sessionId],
    []
  );

  return {
    sessionUiStateMap,
    contextOverrideMap,
    updateSessionUiState,
    applyContextOverride,
    persistContext,
    isCurrentRequest,
    nextRequestId,
    getSessionSnapshot,
  };
};
