// replayOverlayLocalAudio keeps local evidence finalization separate from send flows.

import type { Logger } from 'lib/logger/Logger';
import type { InterviewMode } from 'renderer/application/domain/interviewMode/interviewModeTypes';
import type {
  CapturedAudioSegmentInput,
  LocalAudioSegmentInput,
} from 'renderer/application/domain/replay/audioBindings';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';

/** 发送边界使用的 local 音频协调器端口。 */
export type ReplayLocalAudioCoordinator = {
  /** 封存当前 local 音频并为下一轮重启 local 捕获。 */
  finalizeLocalAudioSegment?: () => Promise<LocalAudioSegmentInput | null>;
  /** 在同一发送边界封存 local 与 remote 音频。 */
  finalizeReplayAudioSegments?: () => Promise<{
    /** 当前 local 捕获封存的片段。 */
    local: LocalAudioSegmentInput | null;
    /** 当前 remote STT 同源捕获封存的片段。 */
    remote: CapturedAudioSegmentInput | null;
  }>;
};

/** 发送边界得到的双方音频结果。 */
export type ReplayFinalizedAudioEvidence = {
  /** 己方独立捕获片段。 */
  local: LocalAudioSegmentInput | null;
  /** 对方 STT 同源捕获片段。 */
  remote: CapturedAudioSegmentInput | null;
};

/** 中文：为失败轮次证据生成完整归属键，隔离同一会话中停止重开的 STT 录音。 */
export const buildReplayEvidenceKey = (input: {
  /** 中文：复习计划或面试会话 ID。 */
  sessionId: string;
  /** 中文：录音归属的面试角色。 */
  mode: InterviewMode;
  /** 中文：录音提交时的活动卡片；新问题时为空。 */
  cardId: string | null;
  /** 中文：本次活动 STT 生命周期身份。 */
  sttSessionIdentity?: string | null;
  /** 中文：单次提问恢复 ID；重试复用，避免同一 STT 会话里的新问题复用旧录音。 */
  recoveryId?: string | null;
}): string =>
  JSON.stringify([
    input.sessionId,
    input.mode,
    input.cardId,
    input.sttSessionIdentity ?? null,
    input.recoveryId ?? null,
  ]);

/** 中文：失败轮次保留已封存的音频和归属，直到同一目标重试成功。 */
type RetainedEvidence = {
  /** 中文：失败时冻结的会话、模式与卡片身份。 */
  key: string;
  /** 中文：单次提问恢复 ID；用于页面显式丢弃失败轮次。 */
  recoveryId?: string;
  /** 中文：同一发送边界已封存的双方音频。 */
  segments: ReplayFinalizedAudioEvidence;
};
const retainedEvidence = new WeakMap<
  ReplayLocalAudioCoordinator,
  Map<string, RetainedEvidence>
>();
const activeSentenceBoundaries = new WeakMap<
  ReplayLocalAudioCoordinator,
  Promise<void>
>();

/** 中文：按采集器串行收尾边界，返回一次性释放函数；无采集器时无需互斥。 */
export const acquireSentenceBoundary = async (
  /** 中文：需要冻结发送边界的采集协调器。 */
  coordinator: ReplayLocalAudioCoordinator | undefined
): Promise<() => void> => {
  if (!coordinator) return () => undefined;
  const previous =
    activeSentenceBoundaries.get(coordinator) ?? Promise.resolve();
  let releaseCurrent: () => void = () => {};
  const current = new Promise<void>(resolve => {
    releaseCurrent = resolve;
  });
  const queued = previous.then(() => current);
  activeSentenceBoundaries.set(coordinator, queued);
  await previous;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    releaseCurrent();
    if (activeSentenceBoundaries.get(coordinator) === queued) {
      activeSentenceBoundaries.delete(coordinator);
    }
  };
};

/** 中文：只返回完全匹配的失败轮次；其他目标不会复用旧录音。 */
export const getRetainedReplayAudio = (
  /** 中文：本次采集的稳定协调器实例。 */
  coordinator: ReplayLocalAudioCoordinator | undefined,
  /** 中文：重试请求冻结的目标身份。 */
  key: string
): ReplayFinalizedAudioEvidence | null => {
  if (!coordinator) return null;
  return retainedEvidence.get(coordinator)?.get(key)?.segments ?? null;
};

/** 中文：保留失败轮次的双方证据；无协调器时没有可重试的采集会话。 */
export const retainReplayAudio = (
  /** 中文：本次采集的稳定协调器实例。 */
  coordinator: ReplayLocalAudioCoordinator | undefined,
  /** 中文：音频封存时冻结的目标身份。 */
  key: string,
  /** 中文：需要留待重试的音频片段。 */
  segments: ReplayFinalizedAudioEvidence,
  /** 中文：供重试与丢弃操作沿用的单次提问身份。 */
  recoveryId?: string
): void => {
  if (!coordinator) return;
  const records =
    retainedEvidence.get(coordinator) ?? new Map<string, RetainedEvidence>();
  records.set(key, { key, recoveryId, segments });
  retainedEvidence.set(coordinator, records);
};

/** 中文：确认同一目标已成功收尾，移除内存中的重试引用。 */
export const releaseRetainedReplayAudio = (
  /** 中文：本次采集的稳定协调器实例。 */
  coordinator: ReplayLocalAudioCoordinator | undefined,
  /** 中文：已经成功提交的目标身份。 */
  key: string
): void => {
  if (!coordinator) return;
  retainedEvidence.get(coordinator)?.delete(key);
};

/** 中文：用户明确放弃失败问题时，移除该恢复 ID 下保留的音频引用。 */
export const discardRetainedReplayAudio = (
  /** 中文：本次采集的稳定协调器实例。 */
  coordinator: ReplayLocalAudioCoordinator | undefined,
  /** 中文：失败问题的单次恢复身份。 */
  recoveryId: string
): void => {
  if (!coordinator) return;
  const records = retainedEvidence.get(coordinator);
  if (!records) return;
  for (const [key, record] of records) {
    if (record.recoveryId === recoveryId) records.delete(key);
  }
};

/**
 * 在同一发送边界封存双方音频；任一路失败都不能阻断文本或 AI 主链路。
 */
export const finalizeReplayAudioEvidence = async (input: {
  /** 提供双方原子封存能力的 STT 协调器。 */
  coordinator?: ReplayLocalAudioCoordinator;
  /** 仅记录安全错误摘要的日志端口。 */
  logger?: Logger;
}): Promise<ReplayFinalizedAudioEvidence> => {
  try {
    if (input.coordinator?.finalizeReplayAudioSegments) {
      return await input.coordinator.finalizeReplayAudioSegments();
    }
    return {
      local: (await input.coordinator?.finalizeLocalAudioSegment?.()) ?? null,
      remote: null,
    };
  } catch (error) {
    input.logger?.warn('replay.audio.finalize_for_send.failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return { local: null, remote: null };
  }
};

/**
 * 在发送边界封存 local 音频。录音故障不能阻断远端 STT 或 AI 主链路。
 */
export const finalizeReplayLocalAudio = async (input: {
  coordinator?: ReplayLocalAudioCoordinator;
  logger?: Logger;
}): Promise<LocalAudioSegmentInput | null> => {
  try {
    return (await input.coordinator?.finalizeLocalAudioSegment?.()) ?? null;
  } catch (error) {
    input.logger?.warn('replay.audio.local.finalize_for_send.failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
};

/**
 * 将已封存的 local 音频绑定到确定的卡片；失败时保留主链路可用性。
 */
export const bindReplayLocalAudio = async (input: {
  replayService: InterviewReplayService;
  sessionId: string;
  activeCardId: string | null;
  mode: InterviewMode;
  segment: LocalAudioSegmentInput | null;
  logger?: Logger;
}): Promise<void> => {
  if (!input.segment) {
    return;
  }
  try {
    await input.replayService.bindLocalAudioSegment({
      sessionId: input.sessionId,
      activeCardId: input.activeCardId,
      mode: input.mode,
      segment: input.segment,
    });
  } catch (error) {
    input.logger?.warn('replay.audio.local.bind_for_send.failed', {
      sessionId: input.sessionId,
      cardId: input.activeCardId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
