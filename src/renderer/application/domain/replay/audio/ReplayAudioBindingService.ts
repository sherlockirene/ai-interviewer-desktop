import type { Logger } from 'lib/logger/Logger';
import type {
  InterviewCard,
  InterviewCardUpdate,
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';
import { resolveAudioSemanticRole } from '../../interviewMode/interviewModeRouting';
import type { InterviewMode } from '../../interviewMode/interviewModeTypes';

import {
  type AudioBindingSlot,
  type BindAudioSegmentResult,
  type BindLocalAudioSegmentResult,
  type CapturedAudioSegmentInput,
  type LocalAudioSegmentInput,
  bindUnboundAudioSegment,
  buildAudioBindingSegment,
  buildUnboundAudioSegment,
  mergeAudioBinding,
  mergeUnboundAudioSegment,
  readUnboundAudioSegments,
  removeAudioBindingSegment,
  removeUnboundAudioSegment,
  resolveAudioBindingSlot,
} from '../audioBindings';

/** 复盘音频绑定服务依赖。 */
export type ReplayAudioBindingServiceDeps = {
  /** 读取当前会话快照。 */
  getSession: (
    /** 当前面试会话 ID。 */
    sessionId: string
  ) => InterviewSession | undefined;
  /** 读取当前已加载卡片。 */
  getCard: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string
  ) => InterviewCard | undefined;
  /** 写回卡片音频 metadata。 */
  updateCard: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 卡片持久化补丁。 */
    patch: InterviewCardUpdate
  ) => Promise<unknown>;
  /** 写回会话未绑定音频 metadata。 */
  updateSession: (
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 会话持久化补丁。 */
    patch: InterviewSessionUpdate
  ) => Promise<unknown>;
  /** 当前时间函数；用于稳定绑定时间。 */
  now: () => number;
  /** 仅记录标识和统计信息的应用日志。 */
  logger: Logger;
};

/** 本地音频绑定参数。 */
export type BindReplayLocalAudioInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 提交瞬间的当前卡片 ID。 */
  activeCardId: string | null;
  /** 当前面试模式；决定 local 音频业务语义。 */
  mode: InterviewMode;
  /** 已封存的本地音频片段。 */
  segment: LocalAudioSegmentInput;
  /** 测试或恢复流程注入的绑定时间。 */
  now?: number;
};

/** 双方音频绑定参数；音频事实已经包含物理来源。 */
export type BindReplayCapturedAudioInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 提交瞬间的目标卡片 ID。 */
  activeCardId: string | null;
  /** 当前面试模式；与音频来源共同决定业务语义。 */
  mode: InterviewMode;
  /** 已封存且尚未决定卡片归属的音频片段。 */
  segment: CapturedAudioSegmentInput;
  /** 测试或恢复流程注入的绑定时间。 */
  now?: number;
};

/** 未绑定音频恢复参数。 */
export type RebindReplayAudioInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 用户选择的目标卡片 ID。 */
  cardId: string;
  /** 待恢复片段 ID。 */
  segmentId: string;
  /** 测试或恢复流程注入的绑定时间。 */
  now?: number;
};

/** 已绑定音频删除参数。 */
export type DeleteReplayAudioBindingInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 目标卡片 ID。 */
  cardId: string;
  /** 音频所在业务槽位。 */
  slot: AudioBindingSlot;
  /** 待删除片段 ID。 */
  segmentId: string;
};

/** 未绑定音频删除参数。 */
export type DeleteReplayUnboundAudioInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 待删除的未绑定片段 ID。 */
  segmentId: string;
};

/** 统一处理 local 音频绑定、未绑定恢复和 metadata 删除。 */
export class ReplayAudioBindingService {
  public constructor(
    /** 音频绑定所需的状态读取、持久化和日志依赖。 */
    private readonly deps: ReplayAudioBindingServiceDeps
  ) {}

  public async bindLocal(
    /** 本次 local 音频绑定快照。 */
    input: BindReplayLocalAudioInput
  ): Promise<BindLocalAudioSegmentResult> {
    return this.bindCaptured({
      ...input,
      segment: {
        ...input.segment,
        audioParty: 'local',
      },
    });
  }

  public async bindCaptured(
    /** 本次双方音频绑定快照。 */
    input: BindReplayCapturedAudioInput
  ): Promise<BindAudioSegmentResult> {
    const semanticRole = resolveAudioSemanticRole(
      input.mode,
      input.segment.audioParty
    );
    const persistUnbound = async (
      /** 无法安全绑定到卡片的原因。 */
      reason:
        | 'missing_active_card'
        | 'missing_loaded_card'
        | 'binding_persistence_failed'
    ): Promise<void> => {
      const session = this.deps.getSession(input.sessionId);
      await this.deps.updateSession(input.sessionId, {
        metadata: mergeUnboundAudioSegment(
          session?.metadata ?? {},
          buildUnboundAudioSegment({
            audioParty: input.segment.audioParty,
            semanticRole,
            reason,
            segment: input.segment,
            unboundAt: input.now ?? this.deps.now(),
          })
        ),
      });
    };
    if (!input.activeCardId) {
      await persistUnbound('missing_active_card');
      return { kind: 'unbound', reason: 'missing_active_card', semanticRole };
    }
    const card = this.deps.getCard(input.sessionId, input.activeCardId);
    if (!card || card.interviewId !== input.sessionId) {
      await persistUnbound('missing_loaded_card');
      return { kind: 'unbound', reason: 'missing_loaded_card', semanticRole };
    }
    const slot = resolveAudioBindingSlot(semanticRole);
    try {
      await this.deps.updateCard(input.sessionId, card.cardId, {
        metadata: mergeAudioBinding(
          card.metadata,
          slot,
          buildAudioBindingSegment({
            audioParty: input.segment.audioParty,
            semanticRole,
            segment: input.segment,
            boundAt: input.now ?? this.deps.now(),
          })
        ),
      });
    } catch {
      await persistUnbound('binding_persistence_failed');
      this.deps.logger.warn('replay.audio.binding.persist.failed', {
        sessionId: input.sessionId,
        cardId: card.cardId,
        segmentId: input.segment.segmentId,
        audioParty: input.segment.audioParty,
      });
      return {
        kind: 'unbound',
        reason: 'binding_persistence_failed',
        semanticRole,
      };
    }
    this.deps.logger.info('replay.audio.bound', {
      sessionId: input.sessionId,
      cardId: card.cardId,
      slot,
      semanticRole,
      audioParty: input.segment.audioParty,
    });
    return { kind: 'bound', cardId: card.cardId, slot, semanticRole };
  }

  public async rebind(
    /** 本次未绑定片段恢复快照。 */
    input: RebindReplayAudioInput
  ): Promise<BindLocalAudioSegmentResult | { kind: 'missing_target' }> {
    const session = this.deps.getSession(input.sessionId);
    const card = this.deps.getCard(input.sessionId, input.cardId);
    const unbound = readUnboundAudioSegments(session?.metadata).find(
      item => item.segmentId === input.segmentId
    );
    if (!session || !card || !unbound) return { kind: 'missing_target' };
    const slot = resolveAudioBindingSlot(unbound.semanticRole);
    await this.deps.updateCard(input.sessionId, input.cardId, {
      metadata: mergeAudioBinding(
        card.metadata,
        slot,
        bindUnboundAudioSegment(unbound, input.now ?? this.deps.now())
      ),
    });
    await this.deps.updateSession(input.sessionId, {
      metadata: removeUnboundAudioSegment(session.metadata, input.segmentId),
    });
    return {
      kind: 'bound',
      cardId: input.cardId,
      slot,
      semanticRole: unbound.semanticRole,
    };
  }

  public async deleteBinding(
    /** 本次已绑定片段删除快照。 */
    input: DeleteReplayAudioBindingInput
  ): Promise<void> {
    const card = this.deps.getCard(input.sessionId, input.cardId);
    if (!card) return;
    await this.deps.updateCard(input.sessionId, input.cardId, {
      metadata: removeAudioBindingSegment(
        card.metadata,
        input.slot,
        input.segmentId
      ),
    });
  }

  public async deleteUnbound(
    /** 本次未绑定片段删除快照。 */
    input: DeleteReplayUnboundAudioInput
  ): Promise<void> {
    const session = this.deps.getSession(input.sessionId);
    if (!session) return;
    await this.deps.updateSession(input.sessionId, {
      metadata: removeUnboundAudioSegment(session.metadata, input.segmentId),
    });
  }
}
