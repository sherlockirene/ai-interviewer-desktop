// useReplayReviewActions owns review generation and coverage-confirmation flows.

import { useCallback, useRef, useState } from 'react';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';

import type { InterviewMode } from 'renderer/application/domain/interviewMode/interviewModeTypes';
import { getInterviewSessionKind } from 'renderer/application/domain/interviewMode/interviewSessionKind';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';
import type { SessionReviewProgressPhase } from 'renderer/application/types/InterviewReplayTypes';
import type { ReplayConfirmationDialogState } from '../model/replayConfirmationDialog';

export type UseReplayReviewActionsInput = {
  runtimeService: InterviewReplayService;
  interviewMode: InterviewMode;
  blockSessionReviewForRealtimeStt: () => boolean;
  /** 中文：派发复盘动作；此模块只负责触发，不消费返回值。 */
  onOverlayAction: (action: InterviewUserAction) => Promise<unknown>;
};

/** 单卡、整轮复盘和覆盖率确认动作的唯一组合边界。 */
export const useReplayReviewActions = ({
  runtimeService,
  interviewMode,
  blockSessionReviewForRealtimeStt,
  onOverlayAction,
}: UseReplayReviewActionsInput) => {
  const [replayConfirmationDialog, setReplayConfirmationDialog] =
    useState<ReplayConfirmationDialogState | null>(null);
  /** 中文：逐会话记录提交与取消，避免不同会话互相阻塞。 */
  const mockSubmissions = useRef(
    new Map<string, { cardId: string; cancelled: boolean }>()
  );
  /** 中文：停止指定会话的模拟出题，而不是当前页面的其他请求。 */
  const onCancelMockAnswer = useCallback(
    (sessionId: string, cardId: string) => {
      const request = mockSubmissions.current.get(sessionId);
      if (request?.cardId === cardId) request.cancelled = true;
      runtimeService.cancelMockNextQuestion(sessionId, cardId);
    },
    [runtimeService]
  );

  /** 保存当前回答后才生成下一题，保存失败时保留当前题。 */
  const onSubmitMockAnswer = useCallback(
    async (
      /** 当前题卡 ID。 */ cardId: string,
      /** 用户最终回答。 */ text: string,
      /** 发起作答时所属的会话，避免异步停止时切换到其他会话。 */ expectedSessionId?: string
    ) => {
      const view = runtimeService.getViewState();
      const sessionId = expectedSessionId ?? view.selectedSessionId;
      const session =
        sessionId === view.selectedSessionId
          ? view.selectedSession
          : view.sessions.find(item => item.id === sessionId);
      if (
        !sessionId ||
        !session ||
        getInterviewSessionKind(session.metadata) !== 'mock' ||
        mockSubmissions.current.has(sessionId)
      )
        return;
      const request = { cardId, cancelled: false };
      mockSubmissions.current.set(sessionId, request);
      try {
        if (!text.trim()) throw new Error('candidate_answer_required');
        const next = await runtimeService.submitMockAnswer(
          sessionId,
          cardId,
          text
        );
        if (request.cancelled) return;
        if (
          !next &&
          runtimeService.getViewState().selectedSessionId === sessionId
        )
          throw new Error('mock_question_not_created');
      } catch (error) {
        if (request.cancelled) return;
        const reason = error instanceof Error ? error.message : '';
        const notification =
          reason === 'mock_question_repeated'
            ? {
                code: reason,
                key: 'repeatedQuestion',
                message:
                  '模型重复生成了已问过的问题，回答已保存，请重试或更换模型。',
              }
            : reason === 'candidate_answer_required'
              ? {
                  code: reason,
                  key: 'answerRequired',
                  message: '请先填写回答再继续。',
                }
              : reason === 'question_direction_uncertain' ||
                  reason === 'mock_review_not_ready'
                ? {
                    code: 'mock_review_uncertain',
                    key: 'reviewUncertain',
                    message: '本题复盘信息不足，请补充回答或重试。',
                  }
                : reason === 'mock_question_not_created'
                  ? {
                      code: reason,
                      key: 'nextQuestionMissing',
                      message: '回答已保存，但未能创建下一题，请重试。',
                    }
                  : {
                      code: 'mock_interview_failed',
                      key: 'failed',
                      message: '模拟面试未能继续，请检查模型服务后重试。',
                    };
        getNotificationRuntime().center.notify({
          level: 'error',
          code: notification.code,
          message: notification.message,
          messageTranslation: { key: `mockInterview.${notification.key}` },
          action: {
            id: 'open_session',
            label: '前往处理',
            labelTranslation: { key: 'actions.openSession' },
            sessionId,
          },
          dedupeKey: `mock-interview:${sessionId}:${cardId}:${notification.code}`,
          ttlMs: null,
        });
        throw error;
      } finally {
        if (mockSubmissions.current.get(sessionId) === request)
          mockSubmissions.current.delete(sessionId);
      }
    },
    [runtimeService]
  );

  const onGenerateCardReview = useCallback(
    (cardId: string, options?: { force: boolean }) => {
      const sessionId = runtimeService.getViewState().selectedSessionId;
      if (!sessionId) {
        return;
      }
      // 工作流已将安全错误写入页面状态，页面动作只需收口异步拒绝。
      void runtimeService
        .generateCardReview(sessionId, cardId, options)
        .catch(() => undefined);
    },
    [runtimeService]
  );

  const onRestoreCardReview = useCallback(
    (cardId: string) => {
      const sessionId = runtimeService.getViewState().selectedSessionId;
      if (!sessionId) return;
      void runtimeService
        .restoreCardReview(sessionId, cardId)
        .catch(() => undefined);
    },
    [runtimeService]
  );

  const onGenerateSessionReview = useCallback(() => {
    const sessionId = runtimeService.getViewState().selectedSessionId;
    if (!sessionId) {
      return;
    }
    if (blockSessionReviewForRealtimeStt()) return;
    if (interviewMode === 'interviewer') {
      void runtimeService.generateInterviewerSessionReviewWithMissing(
        sessionId,
        'generating_session'
      );
      return;
    }
    void runtimeService.generateSessionReview(sessionId);
  }, [blockSessionReviewForRealtimeStt, interviewMode, runtimeService]);

  const onRetrySessionReview = useCallback(
    (/** 上一次失败所在阶段。 */ phase: SessionReviewProgressPhase) => {
      const sessionId = runtimeService.getViewState().selectedSessionId;
      if (!sessionId) return;
      if (blockSessionReviewForRealtimeStt()) return;
      if (interviewMode === 'interviewer') {
        void runtimeService.generateInterviewerSessionReviewWithMissing(
          sessionId,
          phase
        );
        return;
      }
      void runtimeService.generateSessionReview(sessionId, phase);
    },
    [blockSessionReviewForRealtimeStt, interviewMode, runtimeService]
  );

  const onRestoreSessionReview = useCallback(() => {
    const sessionId = runtimeService.getViewState().selectedSessionId;
    if (!sessionId) return;
    void runtimeService.restoreSessionReview(sessionId).catch(() => undefined);
  }, [runtimeService]);

  const onGenerateFirstQuestion = useCallback(
    (/** 用户自由输入的可选出题方向。 */ direction: string) => {
      const view = runtimeService.getViewState();
      const sessionId = view.selectedSessionId;
      const isMock =
        getInterviewSessionKind(view.selectedSession?.metadata) === 'mock';
      if (!sessionId || (interviewMode !== 'interviewer' && !isMock)) return;
      void runtimeService
        .generateInterviewerFirstQuestion(sessionId, direction)
        .catch(() => undefined);
    },
    [interviewMode, runtimeService]
  );

  const onGenerateSessionReviewDirectly = useCallback(() => {
    const sessionId = runtimeService.getViewState().selectedSessionId;
    if (!sessionId) {
      return;
    }
    if (blockSessionReviewForRealtimeStt()) return;
    if (interviewMode === 'interviewer') {
      void runtimeService.generateInterviewerSessionReviewWithMissing(
        sessionId,
        'generating_session'
      );
      return;
    }
    void runtimeService.generateSessionReviewDirectly(sessionId);
  }, [blockSessionReviewForRealtimeStt, interviewMode, runtimeService]);

  const onCompleteMissingSessionReviewCards = useCallback(
    (_cardIds: string[]) => {
      const sessionId = runtimeService.getViewState().selectedSessionId;
      if (!sessionId) {
        return;
      }
      if (blockSessionReviewForRealtimeStt()) return;
      if (interviewMode === 'interviewer') {
        void runtimeService.generateInterviewerSessionReviewWithMissing(
          sessionId
        );
        return;
      }
      void runtimeService.generateSessionReview(sessionId);
    },
    [blockSessionReviewForRealtimeStt, interviewMode, runtimeService]
  );

  const onRequestSessionReviewCoverage = useCallback(() => {
    const sessionId = runtimeService.getViewState().selectedSessionId;
    if (!sessionId) return;
    if (blockSessionReviewForRealtimeStt()) return;
    const mode =
      interviewMode === 'interviewer' ? 'interviewer' : 'interviewee';
    void runtimeService
      .resolveSessionReviewCoverage(sessionId, mode)
      .then(decision => {
        if (!decision.shouldConfirm) {
          if (decision.recommendedAction === 'empty_session') return;
          if (mode === 'interviewer') {
            void runtimeService.generateInterviewerSessionReviewWithMissing(
              sessionId,
              'generating_session'
            );
            return;
          }
          void runtimeService.generateSessionReview(sessionId);
          return;
        }
        setReplayConfirmationDialog({
          kind: 'session_review_coverage',
          mode: decision.mode,
          totalCount: decision.totalCount,
          readyCount: decision.readyCount,
          missingCount: decision.missingCount,
          missingCardIds: decision.missingCardIds,
          missingTextCardIds: decision.missingTextCardIds,
          missingQuestionTextCount: decision.missingQuestionTextCount,
          missingCandidateAnswerTextCount:
            decision.missingCandidateAnswerTextCount,
          audioBackedTextFieldCount: decision.audioBackedTextFieldCount,
          unavailableTextFieldCount: decision.unavailableTextFieldCount,
          canGenerateDirectly: decision.canGenerateDirectly,
        });
      });
  }, [blockSessionReviewForRealtimeStt, interviewMode, runtimeService]);

  const onRequestCardDelete = useCallback(
    (input: { cardId: string; questionText: string }) => {
      setReplayConfirmationDialog({ kind: 'delete_card', ...input });
    },
    []
  );

  const onCloseReplayConfirmationDialog = useCallback(() => {
    setReplayConfirmationDialog(null);
  }, []);

  const onConfirmReplayConfirmationDialog = useCallback(() => {
    const dialog = replayConfirmationDialog;
    setReplayConfirmationDialog(null);
    if (!dialog) {
      return;
    }
    if (dialog.kind === 'delete_card') {
      void onOverlayAction({ type: 'DELETE_CARD', cardId: dialog.cardId });
      return;
    }
    onCompleteMissingSessionReviewCards(dialog.missingCardIds);
  }, [
    onCompleteMissingSessionReviewCards,
    onOverlayAction,
    replayConfirmationDialog,
  ]);

  const onGenerateReplayConfirmationDirectly = useCallback(() => {
    const dialog = replayConfirmationDialog;
    setReplayConfirmationDialog(null);
    if (dialog?.kind === 'session_review_coverage') {
      onGenerateSessionReviewDirectly();
    }
  }, [onGenerateSessionReviewDirectly, replayConfirmationDialog]);

  const onCancelReviewGeneration = useCallback(() => {
    const sessionId = runtimeService.getViewState().selectedSessionId;
    if (!sessionId) return;
    // 中文：取消时把动作所属会话显式传下去，不能由下层再猜当前目标。
    runtimeService.cancelReviewGeneration(sessionId, interviewMode);
  }, [interviewMode, runtimeService]);

  return {
    replayConfirmationDialog,
    onGenerateCardReview,
    onRestoreCardReview,
    onGenerateSessionReview,
    onGenerateSessionReviewDirectly,
    onRetrySessionReview,
    onRestoreSessionReview,
    onGenerateFirstQuestion,
    onSubmitMockAnswer,
    onCancelMockAnswer,
    onCompleteMissingSessionReviewCards,
    onRequestSessionReviewCoverage,
    onRequestCardDelete,
    onCloseReplayConfirmationDialog,
    onConfirmReplayConfirmationDialog,
    onGenerateReplayConfirmationDirectly,
    onCancelReviewGeneration,
  };
};
