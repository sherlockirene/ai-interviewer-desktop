import type { AiQuestionInput } from 'lib/ai/types';
import { useCallback, useRef } from 'react';
import { buildRemoteCaptureDraft } from 'renderer/application/domain/interviewMode/captureDraftInput';
import type { InterviewMode } from 'renderer/application/domain/interviewMode/interviewModeTypes';
// Handler factory for InterviewOverlay interaction callbacks.
import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';

type UseInterviewOverlayHandlersInput = {
  /** 中文：当前正在显示并接收操作的卡片 ID。 */
  activeCardId: string | null;
  /** 中文：当前卡片的问题文本，用于生成回答请求。 */
  activeQuestionText: string;
  /** 中文：待提交问题来自用户输入还是语音转写。 */
  pendingSource?: 'stt' | 'user';
  /** 中文：当前待提交问题的时间戳；异步发送完成后用于防止误清理新草稿。 */
  pendingQuestionTimestamp?: number;
  /** 中文：当前面试业务模式，决定提交 action 的类型和输入结构。 */
  interviewMode: InterviewMode;
  /** 中文：统一 action 入口；返回 false 表示发送失败，其余返回值由调用方忽略。 */
  onUserAction: (action: InterviewUserAction) => unknown;
};

export const useInterviewOverlayHandlers = (
  input: UseInterviewOverlayHandlersInput
) => {
  /** 中文：保存最新动作上下文，让稳定命令入口不捕获过期卡片或回调。 */
  const latestInputRef = useRef<UseInterviewOverlayHandlersInput>(input);
  latestInputRef.current = input;

  const handleGenerateAnswer = useCallback((question: string) => {
    if (!question) {
      return;
    }
    const currentInput = latestInputRef.current;
    currentInput.onUserAction({
      type: 'AI_REQUEST_ANSWER',
      question,
      cardId: currentInput.activeCardId || undefined,
    });
  }, []);

  const handleStopAnswer = useCallback(() => {
    latestInputRef.current.onUserAction({
      type: 'AI_CANCEL_ANSWER',
    });
  }, []);

  const handlePendingGetAnswer = useCallback(
    async (question: string, aiInput?: AiQuestionInput) => {
      const currentInput = latestInputRef.current;
      /** 中文：固定本次提交开始时的 Pending 身份，避免迟到接受动作消费新草稿。 */
      const pendingQuestionTimestamp = currentInput.pendingQuestionTimestamp;
      // Note: empty draft is allowed — user may click "Commit and send" during STT
      // recording with only buffered audio (no typed text).
      // handleAiRequest will commit STT and merge committedText if available.
      const trimmed = question.trim();

      if (currentInput.interviewMode === 'interviewer') {
        const draft = buildRemoteCaptureDraft({
          mode: 'interviewer',
          text: trimmed,
          source: currentInput.pendingSource,
        });
        return await currentInput.onUserAction({
          type: 'SUBMIT_CAPTURE_DRAFT',
          draft,
        });
      }

      // 先发送 AI_REQUEST_ANSWER
      // handleAiRequest 内部会：
      //   1. 检查 sentence_window_commit 模式 + listening 状态
      //   2. 调用 commitWindowNow() → 触发 STT 转录+计费(reserve→settle)
      //   3. 将 committedText 合并到问题中
      // 此时 pendingQuestion 还未被清除，merge 逻辑可用
      const result = await currentInput.onUserAction({
        type: 'AI_REQUEST_ANSWER',
        question: trimmed,
        aiInput,
      });
      if (result === false) return false;

      // 再接受 pending question（清除缓冲）
      latestInputRef.current.onUserAction({
        type: 'ACCEPT_PENDING_QUESTION',
        mode: 'create',
        ...(pendingQuestionTimestamp !== undefined
          ? { expectedTimestamp: pendingQuestionTimestamp }
          : {}),
      });
    },
    []
  );

  const handlePendingQuestionChange = useCallback((text: string) => {
    latestInputRef.current.onUserAction({
      type: 'SET_PENDING_QUESTION',
      text,
      source: 'user',
    });
  }, []);

  const handlePendingQuestionClear = useCallback(() => {
    latestInputRef.current.onUserAction({
      type: 'DISMISS_PENDING_QUESTION',
    });
  }, []);

  const handlePendingUndo = useCallback(() => {
    latestInputRef.current.onUserAction({
      type: 'UNDO_STT_APPEND',
    });
  }, []);

  const handlePendingResetTranscript = useCallback(() => {
    latestInputRef.current.onUserAction({
      type: 'CLEAR_STT_TRANSCRIPT',
    });
  }, []);

  return {
    handleGenerateAnswer,
    handleStopAnswer,
    handlePendingGetAnswer,
    handlePendingQuestionChange,
    handlePendingQuestionClear,
    handlePendingUndo,
    handlePendingResetTranscript,
  };
};
