import type { Logger } from 'lib/logger/Logger';

import type { InterviewMode } from '../../interviewMode/interviewModeTypes';
import type {
  BindAudioSegmentResult,
  CapturedAudioSegmentInput,
  LocalAudioSegmentInput,
} from '../audioBindings';

/** 提交开始时冻结的音频归属快照。 */
export type ReplayAudioSubmitSnapshot = {
  /** 当前复盘会话 ID。 */
  sessionId: string;
  /** 提交瞬间的面试模式。 */
  mode: InterviewMode;
  /** 提交动作开始前的 active card。 */
  oldActiveCardId: string | null;
};

/** 文本提交成功后才能确定的卡片目标。 */
export type ReplayAudioSubmitDestination = {
  /** 面试者模式新问题创建出的卡片 ID。 */
  newCardId?: string | null;
  /** 面试官模式本次回答实际写入的卡片 ID。 */
  currentCardId?: string | null;
};

/** 同一提交边界封存的双方音频。 */
export type ReplaySubmittedAudioSegments = {
  /** 己方独立捕获封存的片段。 */
  local: LocalAudioSegmentInput | null;
  /** remote STT 同源捕获封存的片段。 */
  remote: CapturedAudioSegmentInput | null;
};

/** 双方音频提交协调服务依赖。 */
export type ReplayAudioEvidenceServiceDeps = {
  /** 调用通用物理来源绑定入口。 */
  bindAudioSegment: (
    /** 已解析目标卡片的单段音频绑定参数。 */
    input: {
      sessionId: string;
      activeCardId: string | null;
      mode: InterviewMode;
      segment: CapturedAudioSegmentInput;
    }
  ) => Promise<BindAudioSegmentResult>;
  /** 只记录稳定标识和错误摘要的日志端口。 */
  logger: Logger;
};

/** 按提交快照协调双方音频绑定，不参与捕获、VAD 或文本提交。 */
export class ReplayAudioEvidenceService {
  public constructor(
    /** 通用绑定入口和安全日志依赖。 */
    private readonly deps: ReplayAudioEvidenceServiceDeps
  ) {}

  public async bindSubmitted(
    /** 已完成文本提交且目标卡片确定的双方音频快照。 */
    input: {
      snapshot: ReplayAudioSubmitSnapshot;
      destination: ReplayAudioSubmitDestination;
      segments: ReplaySubmittedAudioSegments;
    }
  ): Promise<void> {
    const sharedTarget =
      input.destination.currentCardId ?? input.snapshot.oldActiveCardId;
    const localTarget =
      input.snapshot.mode === 'interviewee'
        ? input.snapshot.oldActiveCardId
        : sharedTarget;
    const remoteTarget =
      input.snapshot.mode === 'interviewee'
        ? input.destination.newCardId !== undefined
          ? input.destination.newCardId
          : (input.destination.currentCardId ?? null)
        : sharedTarget;

    if (input.segments.local) {
      await this.bindSafely({
        snapshot: input.snapshot,
        activeCardId: localTarget,
        segment: { ...input.segments.local, audioParty: 'local' },
      });
    }
    if (input.segments.remote) {
      await this.bindSafely({
        snapshot: input.snapshot,
        activeCardId: remoteTarget,
        segment: input.segments.remote,
      });
    }
  }

  private async bindSafely(
    /** 单段音频和提交快照；绑定失败不得阻断另一方或 AI 主链路。 */
    input: {
      snapshot: ReplayAudioSubmitSnapshot;
      activeCardId: string | null;
      segment: CapturedAudioSegmentInput;
    }
  ): Promise<void> {
    try {
      await this.deps.bindAudioSegment({
        sessionId: input.snapshot.sessionId,
        activeCardId: input.activeCardId,
        mode: input.snapshot.mode,
        segment: input.segment,
      });
    } catch (error) {
      this.deps.logger.warn('replay.audio.evidence.bind.failed', {
        sessionId: input.snapshot.sessionId,
        cardId: input.activeCardId,
        segmentId: input.segment.segmentId,
        audioParty: input.segment.audioParty,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
