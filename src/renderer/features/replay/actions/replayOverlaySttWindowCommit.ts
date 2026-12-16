// replayOverlaySttWindowCommit unifies remote STT window commits at send boundaries.

/** 发送动作读取的 STT 窗口状态。 */
export type ReplaySttWindowState = {
  /** 当前 STT 生命周期状态。 */
  status: string;
  /** 当前尚未提交的远端音频时长，单位秒。 */
  windowBufferedSec?: number;
};

/** 发送动作提交远端 STT 窗口所需的最小依赖。 */
export type ReplaySttWindowCommitInput = {
  /** 中文：当前活动 STT 会话的固定模式；只有句窗模式需要显式提交。 */
  getSttSessionMode?: () => string;
  /** STT 状态机；用于锁定一次提交并同步提交结果。 */
  sttController?: {
    getState: () => ReplaySttWindowState;
    setCommitInFlight?: (value: boolean) => boolean;
    setCommitFailed?: (value: boolean) => boolean;
    markWindowCommitCompleted?: (timestamp?: number) => boolean;
  };
  /** STT 协调器；负责将累计远端音频转写为文本。 */
  sttCoordinator?: {
    commitWindowNow: () => Promise<string | undefined>;
    /** 中文：活动长会话按公共分段边界取得确认文本。 */
    finalizeCurrentTurn?: () => Promise<string>;
    /** 中文：活动长会话是否有可用收尾能力。 */
    canFinalizeCurrentTurn?: () => boolean;
  };
  /** 中文：自动触发必须等待 STT 确认尾音，不得回退到临时文本。 */
  requireFinalizedTurn?: boolean;
  /** 中文：手动问答同样收尾支持该能力的连续会话。 */
  finalizeIfSupported?: boolean;
  /** 已确定的复盘会话 ID；用于记录本次 STT 计费。 */
  sessionId: string;
  /** 记录一次实际提交尝试。 */
  incrementAttemptOrPending?: (sessionId: string) => void;
  /** 记录一次成功提交的有效时长。 */
  incrementSuccessOrPending?: (sessionId: string, durationSec: number) => void;
  /** 提交完成后清空 Pending 区的远端转写显示。 */
  onResetTranscript?: () => void;
  /** 中文：向消息中心报告识别收尾失败。 */
  onFailure?: (reason: 'unsupported' | 'failed') => void;
};

/** 远端 STT 窗口提交的结果；未满足提交条件时 text 为空。 */
export type ReplaySttWindowCommitResult = {
  /** 中文：收尾失败时不得继续提交不完整问题。 */
  failed?: boolean;
  /** 本次发送边界转写出的远端文本。 */
  text?: string;
  /** 本次提交前累计的远端音频时长，单位秒。 */
  bufferedSec: number;
};

/**
 * 在发送边界提交当前远端 STT 窗口，并以同一规则维护状态机与计费。
 */
export const commitReplaySttWindow = async (
  input: ReplaySttWindowCommitInput
): Promise<ReplaySttWindowCommitResult> => {
  const sttState = input.sttController?.getState();
  const mode = input.getSttSessionMode?.();
  if (sttState?.status !== 'listening') {
    if (input.requireFinalizedTurn) {
      input.onFailure?.('failed');
      return { bufferedSec: 0, failed: true };
    }
    return { bufferedSec: 0 };
  }
  const isSentenceWindow = mode === 'sentence_window_commit';
  if (
    !isSentenceWindow &&
    !input.requireFinalizedTurn &&
    !(
      input.finalizeIfSupported &&
      input.sttCoordinator?.canFinalizeCurrentTurn?.()
    )
  )
    return { bufferedSec: 0 };

  const bufferedSec = sttState.windowBufferedSec ?? 0;
  input.sttController?.setCommitInFlight?.(true);
  input.sttController?.setCommitFailed?.(false);
  try {
    if (!isSentenceWindow && !input.sttCoordinator?.finalizeCurrentTurn) {
      throw { reason: 'stt_turn_finalization_unsupported' };
    }
    const text = isSentenceWindow
      ? await input.sttCoordinator?.commitWindowNow()
      : await input.sttCoordinator?.finalizeCurrentTurn?.();
    if (text === undefined) throw new Error('stt_window_commit_failed');
    input.sttController?.markWindowCommitCompleted?.(Date.now());
    if (isSentenceWindow) input.onResetTranscript?.();
    if (isSentenceWindow && text?.trim()) {
      input.incrementAttemptOrPending?.(input.sessionId);
      input.incrementSuccessOrPending?.(input.sessionId, bufferedSec);
    }
    return { text, bufferedSec };
  } catch (error) {
    input.sttController?.setCommitInFlight?.(false);
    input.sttController?.setCommitFailed?.(true);
    const unsupported =
      typeof error === 'object' &&
      error !== null &&
      'reason' in error &&
      error.reason === 'stt_turn_finalization_unsupported';
    input.onFailure?.(unsupported ? 'unsupported' : 'failed');
    return { bufferedSec, failed: true };
  }
};
