// replayOverlayAiRequest owns interviewee QA send orchestration.

import type { AiQuestionInput } from 'lib/ai/types';
import type { Logger } from 'lib/logger/Logger';
import type { InterviewAnswerApplicationService } from 'renderer/application/ai/InterviewAnswerApplicationService';
import {
  STT_AUTO_TURN_UNSUPPORTED_NOTIFICATION,
  STT_COMMIT_WINDOW_FAILED_NOTIFICATION,
} from 'renderer/application/domain/notification/mappings/shared/notificationMappingCatalog';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';
import type { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';

import { ensureReplaySessionId } from '../replayOverlayUtils';
import type { ReplayLocalAudioCoordinator } from './replayOverlayLocalAudio';
import {
  acquireSentenceBoundary,
  buildReplayEvidenceKey,
  finalizeReplayAudioEvidence,
  getRetainedReplayAudio,
  releaseRetainedReplayAudio,
  retainReplayAudio,
} from './replayOverlayLocalAudio';
import { commitReplaySttWindow } from './replayOverlaySttWindowCommit';
import { registerReplayPendingAi } from './replayPendingAiCancellation';

/** 同时管理 remote STT 提交与 local 录音封存的协调器端口。 */
export type ReplayOverlaySttCoordinator = ReplayLocalAudioCoordinator & {
  /** 提交本次发送前累计的 remote STT 音频。 */
  commitWindowNow: () => Promise<string | undefined>;
  /** 中文：由活动实时会话完成当前问题的最终文本收尾。 */
  finalizeCurrentTurn?: () => Promise<string>;
  /** 中文：当前长会话是否支持公共轮次收尾。 */
  canFinalizeCurrentTurn?: () => boolean;
};

/** 面试者 QA 发送编排的输入；只包含 action 层所需依赖。 */
export type ExecuteReplayAiRequestInput = {
  /** 当前 QA 发送动作。 */
  action: Extract<InterviewUserAction, { type: 'AI_REQUEST_ANSWER' }>;
  /** 当前选择的会话 ID；缺失时会在发送前创建。 */
  sessionId: string | null;
  /** 当前激活卡片 ID。 */
  activeCardId: string | null;
  /** 将新建卡片设为激活卡片。 */
  setActiveCardId: (value: string | null) => void;
  /** 复盘读写门面。 */
  replayService: InterviewReplayService;
  /** 中文：当前请求绑定的通用生命周期控制器。 */
  requestController?: AiTaskRequestController;
  /** 中文：按会话/卡片取得独立的通用请求控制器。 */
  getTaskControllerForCard?: (cardId: string) => AiTaskRequestController;
  /** 统一 QA AI 请求用例。 */
  interviewAnswerApplicationService: InterviewAnswerApplicationService;
  /** 中文：读取当前活动 STT 会话的固定模式，不读取设置策略对象。 */
  getSttSessionMode?: () => string;
  /** 中文：读取当前活动 STT 生命周期身份，用来阻止重试时混入重开后的新音频。 */
  getSttSessionIdentity?: () => string | null;
  /** 远端 STT 状态机。 */
  sttController?: {
    getState: () => { status: string; windowBufferedSec?: number };
    setCommitInFlight?: (value: boolean) => boolean;
    setCommitFailed?: (value: boolean) => boolean;
    markWindowCommitCompleted?: (timestamp?: number) => boolean;
  };
  /** 双音频 STT 协调器。 */
  sttCoordinator?: ReplayOverlaySttCoordinator;
  /** 记录 STT 提交尝试。 */
  incrementAttemptOrPending?: (sessionId: string) => void;
  /** 记录 STT 提交成功时长。 */
  incrementSuccessOrPending?: (sessionId: string, durationSec: number) => void;
  /** 在会话创建后补写累计 STT 计费。 */
  flushPendingBilling?: (sessionId: string) => void;
  /** 提交远端窗口后清空 Pending 转写显示。 */
  onResetTranscript?: () => void;
  /** 中文：收尾失败或旧轮归属冲突时向上层提示，保留用户输入。 */
  onSttCommitFailure?: () => void;
  /** 从卡片图片引用构造统一 QA 输入。 */
  resolveReplayAiInput: (
    question: string,
    cardId: string | undefined,
    aiInput: AiQuestionInput | undefined
  ) => AiQuestionInput | undefined;
  /** action 层日志门面；不得记录原始音频。 */
  logger?: Logger;
};

/** 执行面试者 QA 发送，按发送边界提交 remote 并绑定 local 音频证据。 */
const executeReplayAiRequestOnce = async (
  input: ExecuteReplayAiRequestInput,
  /** 中文：识别文本和音频证据快照完成后立即释放边界互斥。 */
  releaseSttBoundary: () => void
): Promise<undefined | false> => {
  const resolvedSessionId = await ensureReplaySessionId({
    sessionId: input.sessionId,
    replayService: input.replayService,
  });
  if (!resolvedSessionId) {
    return false;
  }

  const currentSttSessionIdentity = input.getSttSessionIdentity?.() ?? null;
  const evidenceSttSessionIdentity =
    input.action.replayEvidenceSttSessionIdentity ?? currentSttSessionIdentity;
  const evidenceSourceCardId =
    input.action.replayEvidenceCardId !== undefined
      ? input.action.replayEvidenceCardId
      : input.activeCardId;
  if (
    input.action.replayEvidenceRecoveryId &&
    evidenceSourceCardId !== input.activeCardId
  ) {
    input.onSttCommitFailure?.();
    return false;
  }
  const evidenceKey = buildReplayEvidenceKey({
    sessionId: resolvedSessionId,
    mode: 'interviewee',
    cardId: evidenceSourceCardId,
    sttSessionIdentity: evidenceSttSessionIdentity,
    recoveryId: input.action.replayEvidenceRecoveryId,
  });
  const retainedAudio = getRetainedReplayAudio(
    input.sttCoordinator,
    evidenceKey
  );
  const audioSegments =
    retainedAudio ??
    (await finalizeReplayAudioEvidence({
      coordinator: input.sttCoordinator,
      logger: input.logger,
    }));
  input.flushPendingBilling?.(resolvedSessionId);
  const sttSessionRestarted = Boolean(
    retainedAudio &&
      evidenceSttSessionIdentity &&
      currentSttSessionIdentity &&
      evidenceSttSessionIdentity !== currentSttSessionIdentity
  );
  if (sttSessionRestarted && input.action.requireFinalizedStt) {
    getNotificationRuntime().center.notify(
      STT_COMMIT_WINDOW_FAILED_NOTIFICATION
    );
    input.onSttCommitFailure?.();
    return false;
  }
  // 中文：恢复手动文字问题时只带回原录音证据，不把重开后的新 STT 窗口混入旧题。
  const committedStt = sttSessionRestarted
    ? { bufferedSec: 0 }
    : await commitReplaySttWindow({
        getSttSessionMode: input.getSttSessionMode,
        sttController: input.sttController,
        sttCoordinator: input.sttCoordinator,
        sessionId: resolvedSessionId,
        incrementAttemptOrPending: input.incrementAttemptOrPending,
        incrementSuccessOrPending: input.incrementSuccessOrPending,
        onResetTranscript: input.onResetTranscript,
        requireFinalizedTurn: input.action.requireFinalizedStt,
        finalizeIfSupported: true,
        onFailure: reason =>
          getNotificationRuntime().center.notify(
            reason === 'unsupported'
              ? STT_AUTO_TURN_UNSUPPORTED_NOTIFICATION
              : STT_COMMIT_WINDOW_FAILED_NOTIFICATION
          ),
      });
  if (committedStt.failed) {
    retainReplayAudio(
      input.sttCoordinator,
      evidenceKey,
      audioSegments,
      input.action.replayEvidenceRecoveryId
    );
    input.onSttCommitFailure?.();
    return false;
  }
  releaseRetainedReplayAudio(input.sttCoordinator, evidenceKey);
  const question = input.action.question.trim();
  const recognized = committedStt.text?.trim();
  // 中文：连续识别中输入框可能已包含同一轮的定稿前缀；只合并完整前缀，避免吞掉用户改写。
  const sharedPrefix =
    question &&
    recognized &&
    input.getSttSessionMode?.() !== 'sentence_window_commit' &&
    (question.startsWith(recognized) || recognized.startsWith(question));
  const finalQuestion = sharedPrefix
    ? question.length >= recognized.length
      ? question
      : recognized
    : [question, recognized === question ? undefined : recognized]
        .filter((part): part is string => Boolean(part))
        .join('\n');

  // 中文：后续语音属于新题；STT 收尾互斥不应覆盖整段 AI 生成时间。
  releaseSttBoundary();

  if (!finalQuestion) {
    if (audioSegments.local || audioSegments.remote) {
      await input.replayService.bindSubmittedAudioEvidence({
        snapshot: {
          sessionId: resolvedSessionId,
          mode: 'interviewee',
          oldActiveCardId: evidenceSourceCardId,
        },
        destination: { newCardId: null },
        segments: audioSegments,
      });
    }
    return;
  }

  const requestedCardId =
    input.action.cardId || input.activeCardId || undefined;
  const requestedCardController =
    requestedCardId && input.getTaskControllerForCard
      ? input.getTaskControllerForCard(requestedCardId)
      : input.requestController;
  const requestedCardState = requestedCardController?.getState();
  // 中文：准入判断读取控制器真实状态，覆盖 requesting 与 streaming，避免 React 投影滞后。
  const hasActiveRequest =
    requestedCardState?.status === 'requesting' ||
    requestedCardState?.status === 'streaming';
  const targetCardId =
    hasActiveRequest || input.action.forceCreateCard
      ? undefined
      : input.action.cardId || input.activeCardId || undefined;
  const sourceCardId = input.action.cardId || input.activeCardId || undefined;
  let targetRequestController: AiTaskRequestController | null = null;

  if (targetCardId && input.getTaskControllerForCard) {
    targetRequestController = input.getTaskControllerForCard(targetCardId);
  }

  if (!targetRequestController && input.getTaskControllerForCard) {
    try {
      const newCard = await input.replayService.createCard(
        resolvedSessionId,
        finalQuestion
      );
      if (!newCard) {
        return;
      }
      const newCardId = newCard.cardId;
      const pendingCancellation = input.action.queueWhenBusy
        ? registerReplayPendingAi(resolvedSessionId, newCardId)
        : null;
      try {
        if (audioSegments.local || audioSegments.remote) {
          await input.replayService.bindSubmittedAudioEvidence({
            snapshot: {
              sessionId: resolvedSessionId,
              mode: 'interviewee',
              oldActiveCardId: evidenceSourceCardId,
            },
            destination: { newCardId },
            segments: audioSegments,
          });
        }
        if (pendingCancellation?.signal.aborted) return;
        targetRequestController = input.getTaskControllerForCard(newCardId);
        input.setActiveCardId(newCardId);
        await input.interviewAnswerApplicationService.execute({
          source: 'replay',
          question: finalQuestion,
          cardId: newCardId,
          aiInput: input.resolveReplayAiInput(
            finalQuestion,
            sourceCardId,
            input.action.aiInput
          ),
          ...(input.action.queueWhenBusy ? { queueIfAtCapacity: true } : {}),
          ...(pendingCancellation
            ? { abortSignal: pendingCancellation.signal }
            : {}),
          // 中文：与回答叶子订阅相同的会话作用域，保证流式快照可被消费。
          sessionId: resolvedSessionId,
          requestController: targetRequestController,
        });
      } finally {
        pendingCancellation?.release();
      }
      return;
    } catch (error) {
      input.logger?.error('replay.ai.request.create_card.failed', {
        sessionId: resolvedSessionId,
        question,
        error,
      });
      return;
    }
  }

  if (!targetRequestController && input.requestController) {
    targetRequestController = input.requestController;
  }
  if (!targetRequestController) {
    return;
  }

  if (audioSegments.local || audioSegments.remote) {
    await input.replayService.bindSubmittedAudioEvidence({
      snapshot: {
        sessionId: resolvedSessionId,
        mode: 'interviewee',
        oldActiveCardId: evidenceSourceCardId,
      },
      destination: {
        currentCardId: targetCardId ?? input.activeCardId,
      },
      segments: audioSegments,
    });
  }
  await input.interviewAnswerApplicationService.execute({
    source: 'replay',
    question: finalQuestion,
    cardId: targetCardId,
    aiInput: input.resolveReplayAiInput(
      finalQuestion,
      targetCardId,
      input.action.aiInput
    ),
    ...(input.action.queueWhenBusy ? { queueIfAtCapacity: true } : {}),
    // 中文：发送端和 UI 端必须使用同一个复盘会话作用域。
    sessionId: resolvedSessionId,
    requestController: targetRequestController,
  });
};

/** 中文：只序列化同一实时句窗的发送；其他 AI 卡片请求保持并发。 */
export const executeReplayAiRequest = async (
  input: ExecuteReplayAiRequestInput
): Promise<undefined | false> => {
  const needsBoundary =
    (input.getSttSessionMode?.() === 'sentence_window_commit' ||
      input.action.requireFinalizedStt ||
      input.sttCoordinator?.canFinalizeCurrentTurn?.()) &&
    input.sttController?.getState().status === 'listening';
  const release = needsBoundary
    ? await acquireSentenceBoundary(input.sttCoordinator)
    : () => undefined;
  try {
    return await executeReplayAiRequestOnce(input, release);
  } finally {
    release();
  }
};
