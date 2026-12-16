import type {
  CaptureDraft,
  InterviewMode,
} from 'renderer/application/domain/interviewMode/interviewModeTypes';
import {
  CaptureDraftCoordinator,
  type CaptureDraftPersistence,
  type CaptureDraftSubmitResult,
} from 'renderer/application/domain/replay/capture/CaptureDraftCoordinator';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
// actionExecutors contains replay overlay action execution helpers.
import type { PendingQuestion } from 'renderer/application/types/InterviewApplicationTypes';

export type SubmitCaptureDraftResult = CaptureDraftSubmitResult;

/** UI 执行层提交捕获草稿所需参数。 */
export type ExecuteReplaySubmitCaptureDraftInput = {
  /** 当前面试模式。 */
  mode: InterviewMode;
  /** 捕获草稿持久化能力。 */
  replayService: CaptureDraftPersistence;
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 提交瞬间的当前卡片 ID。 */
  activeCardId: string | null;
  /** 当前待提交草稿。 */
  draft: CaptureDraft | undefined;
  /** 问题卡创建成功后更新当前卡片。 */
  setActiveCardId: (value: string | null) => void;
  /** 提交成功或草稿为空时更新草稿状态。 */
  setCaptureDraft: (value: CaptureDraft | undefined) => void;
};

export const executeReplayUpdateCard = async (input: {
  replayService: InterviewReplayService;
  sessionId: string;
  cardId: string;
  questionText?: string;
  answerText?: string;
}) => {
  const { replayService, sessionId, cardId, questionText, answerText } = input;
  await replayService.updateCard(sessionId, cardId, {
    questionText,
    answerText,
  });
};

export const executeReplayCreateCard = async (input: {
  replayService: InterviewReplayService;
  sessionId: string;
  questionText: string;
  setActiveCardId: (value: string | null) => void;
}) => {
  const { replayService, sessionId, questionText, setActiveCardId } = input;
  const created = await replayService.createCard(sessionId, questionText);
  if (created) {
    setActiveCardId(created.cardId);
  }
};

export const executeReplaySubmitCaptureDraft = async (
  /** 当前 UI 提交快照；activeCardId 必须在调用时读取。 */
  input: ExecuteReplaySubmitCaptureDraftInput
): Promise<SubmitCaptureDraftResult> => {
  const draftIsEmpty = !input.draft?.text.trim();
  const result = await new CaptureDraftCoordinator(input.replayService).submit({
    mode: input.mode,
    sessionId: input.sessionId,
    activeCardId: input.activeCardId,
    draft: input.draft,
  });

  if (result.kind === 'empty_draft' && draftIsEmpty) {
    input.setCaptureDraft(undefined);
    return result;
  }
  if (result.kind === 'candidate_answer_saved') {
    input.setCaptureDraft(undefined);
    return result;
  }
  if (result.kind === 'question_created') {
    input.setActiveCardId(result.cardId);
    input.setCaptureDraft(undefined);
  }
  return result;
};

export const executeReplayAcceptPendingQuestion = async (input: {
  replayService: InterviewReplayService;
  sessionId: string;
  mode?: 'create' | 'reuse';
  activeCardId: string | null;
  pendingQuestion: PendingQuestion | undefined;
  setPendingQuestion: (value: PendingQuestion | undefined) => void;
  setActiveCardId: (value: string | null) => void;
}) => {
  const {
    replayService,
    sessionId,
    mode,
    activeCardId,
    pendingQuestion,
    setPendingQuestion,
    setActiveCardId,
  } = input;

  const question = pendingQuestion?.text.trim() ?? '';
  if (!question) {
    setPendingQuestion(undefined);
    return;
  }

  if (mode === 'reuse' && activeCardId) {
    await replayService.updateCard(sessionId, activeCardId, {
      questionText: question,
    });
    setPendingQuestion(undefined);
    return;
  }

  const created = await replayService.createCard(sessionId, question);
  if (created) {
    setActiveCardId(created.cardId);
  }
  setPendingQuestion(undefined);
};

export const executeReplayCancelAnswer = async (input: {
  replayService: InterviewReplayService;
  cardId: string | undefined;
  requestController:
    | import('renderer/application/flows/ai/aiTaskRequestController').AiTaskRequestController
    | null;
  setErrorStatus: (value: null) => void;
}) => {
  const { replayService, cardId, requestController, setErrorStatus } = input;

  // 取消传输；回答持久化由 InterviewAnswerApplicationService 的唯一终态入口负责。
  const requestSessionId = requestController?.getCurrentSessionId?.();
  if (requestSessionId) {
    await replayService.cancelAnswer(cardId, requestSessionId);
  } else {
    await replayService.cancelAnswer(cardId);
  }

  // 立即把 UI 收口到 stopped；partial/最终结果由统一 TaskRunner 终态补入。
  const requestState = requestController?.getState();
  if (requestController && requestState && requestState.status !== 'idle') {
    requestController.markStopped(requestState.generation);
  }

  setErrorStatus(null);
};
