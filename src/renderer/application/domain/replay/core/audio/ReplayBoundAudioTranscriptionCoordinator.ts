// 复盘绑定音频文件转写的应用协调器，隔离 provider、快照和文本同步职责。
import type {
  InterviewCard,
  InterviewCardUpdate,
} from 'shared/interview-replay/types';
import type {
  SttCapabilityRequirement,
  SttCapabilityRoute,
} from 'shared/stt/capabilityRoute';
import type { SttFileTranscriptionSession } from 'shared/stt/fileTranscription';
import type { SttListenConfig } from 'shared/stt/types';

import { BoundAudioTranscriptionService } from '../../audio/BoundAudioTranscriptionService';
import type {
  AudioBindingSlot,
  BoundAudioTranscriptionState,
} from '../../audioBindings';
import { readAudioBindings } from '../../audioBindings';

/** 可选文件转写运行时；缺失时协调器保留稳定的不可用错误语义。 */
export type ReplayBoundAudioTranscriptionRuntime = {
  /** 只使用文件转写能力的 STT facade。 */
  sttFacade: {
    transcribeBoundAudio: (
      /** 已冻结且不包含音频正文的文件转写请求。 */
      input: {
        requestId: string;
        storageRef: string;
        /** 中文：本次文件任务启动时冻结的来源、模型和选择身份。 */
        route: SttCapabilityRoute;
        language?: string;
        listenConfig?: SttListenConfig;
      }
    ) => SttFileTranscriptionSession;
  };
  /** 返回实时 STT 当前生命周期。 */
  getSttStatus: () => 'idle' | 'starting' | 'listening' | 'stopping';
  /** 根据业务执行意图返回任务启动时冻结的 STT 路由。 */
  getRoute: (
    /** 中文：当前复盘任务可接受的 STT 执行形态优先级。 */
    requirement: SttCapabilityRequirement
  ) => SttCapabilityRoute | null;
  /** 返回当前路由的冻结执行配置。 */
  getListenConfig: () => SttListenConfig | undefined;
};

/** 绑定音频协调器依赖；只接收应用端口，不直接访问 UI。 */
export type ReplayBoundAudioTranscriptionCoordinatorDeps = {
  /** 可选文件转写运行时。 */
  transcription?: ReplayBoundAudioTranscriptionRuntime;
  /** 读取当前分页内可见卡片。 */
  getVisibleCard: (
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string
  ) => InterviewCard | undefined;
  /** 持久化绑定音频产生的卡片补丁。 */
  persistCardUpdate: (
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 已完成领域派生的最小补丁。 */
    patch: InterviewCardUpdate
  ) => Promise<void>;
  /** 将问题文本交给既有 stale 传播入口。 */
  synchronizeQuestionText: (
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 最新问题文本。 */
    text: string
  ) => Promise<void>;
  /** 将回答文本交给既有 stale 传播入口。 */
  synchronizeCandidateAnswer: (
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 最新候选人回答。 */
    text: string
  ) => Promise<void>;
  /** 发布不包含音频或转写正文的任务状态。 */
  publishState: (
    /** UI 可观察的转写任务快照。 */
    state: BoundAudioTranscriptionState
  ) => void;
  /** 查询目标会话的整轮流程是否已请求取消。 */
  isCancellationRequested: (
    /** 需要查询取消状态的目标会话。 */
    sessionId?: string
  ) => boolean;
};

/** 单片文件转写的稳定应用输入。 */
export type ReplayBoundAudioSegmentInput = {
  /** 当前会话 ID。 */
  sessionId: string;
  /** 目标卡片 ID。 */
  cardId: string;
  /** 问题或回答音频槽位。 */
  slot: AudioBindingSlot;
  /** 用户选择的片段 ID。 */
  segmentId: string;
};

const IDLE_STATE: BoundAudioTranscriptionState = {
  status: 'idle',
  completedSegments: 0,
  totalSegments: 0,
};

/** 协调绑定音频转写，不承担复盘列表、AI 复盘或 UI 状态推导。 */
export class ReplayBoundAudioTranscriptionCoordinator {
  private readonly service?: BoundAudioTranscriptionService;
  private requestSequence = 0;
  /** 整轮补齐期间保存分页外卡片的最新快照。 */
  private readonly cardSnapshots = new Map<string, InterviewCard>();

  public constructor(
    /** provider、持久化、文本同步和取消端口。 */
    private readonly deps: ReplayBoundAudioTranscriptionCoordinatorDeps
  ) {
    const transcription = deps.transcription;
    if (!transcription) return;
    this.service = new BoundAudioTranscriptionService({
      getCard: (sessionId, cardId) => this.getCard(sessionId, cardId),
      updateCard: (sessionId, cardId, patch) =>
        this.persistCardUpdate(sessionId, cardId, patch),
      getSttStatus: transcription.getSttStatus,
      getRoute: transcription.getRoute,
      getListenConfig: transcription.getListenConfig,
      transcribeBoundAudio: input =>
        transcription.sttFacade.transcribeBoundAudio(input),
      now: () => Date.now(),
      nextRequestId: segmentId => {
        this.requestSequence += 1;
        return `bound-audio-${Date.now()}-${this.requestSequence}-${segmentId}`;
      },
      onTextSynchronized: (sessionId, cardId, slot) =>
        this.synchronizeText(sessionId, cardId, slot),
      onStateChange: deps.publishState,
    });
  }

  /** 读取当前页卡片，或整轮音频补齐暂存的分页外卡片。 */
  public getCard(
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string
  ): InterviewCard | undefined {
    const visibleCard = this.deps.getVisibleCard(sessionId, cardId);
    if (visibleCard) return visibleCard;
    const cachedCard = this.cardSnapshots.get(cardId);
    return cachedCard?.interviewId === sessionId ? cachedCard : undefined;
  }

  /** 转写用户明确选择的一段音频并写入对应文本区。 */
  public async transcribeSegment(
    /** 单片文件转写目标。 */
    input: ReplayBoundAudioSegmentInput
  ): Promise<void> {
    await this.requireService().transcribeSegment({
      ...input,
      writeMode: 'append',
    });
  }

  /** 忽略已有缓存，重新调用当前 provider。 */
  public async retranscribeSegment(
    /** 单片重新转写目标。 */
    input: ReplayBoundAudioSegmentInput
  ): Promise<void> {
    await this.requireService().transcribeSegment({
      ...input,
      writeMode: 'append',
      forceProvider: true,
    });
  }

  /** 严格串行转写槽位内未完成片段。 */
  public async transcribePendingInSlot(
    /** 批量任务的会话、卡片和槽位。 */
    input: Omit<ReplayBoundAudioSegmentInput, 'segmentId'>
  ): Promise<void> {
    await this.requireService().transcribePendingInSlot({
      ...input,
      writeMode: 'append',
    });
  }

  /** 真正取消目标会话的 provider 文件任务。 */
  public cancel(
    /** 要取消的目标会话；省略时兼容原有的当前唯一任务取消行为。 */
    sessionId?: string
  ): void {
    this.service?.cancel(sessionId);
  }

  /** 返回 UI 可观察的脱敏任务状态。 */
  public getState(): BoundAudioTranscriptionState {
    return this.service?.getState() ?? IDLE_STATE;
  }

  /** 在整轮 AI 处理前，按缺失字段串行补齐分页内外卡片。 */
  public async completeMissingText(
    /** 当前会话和待检查的完整卡片快照。 */
    input: {
      sessionId: string;
      card: Pick<InterviewCard, 'cardId' | 'questionText' | 'metadata'>;
    }
  ): Promise<void> {
    if (!this.service) return;
    const cachedCard: InterviewCard = {
      interviewId: input.sessionId,
      createdAt: 0,
      ...input.card,
    };
    this.cardSnapshots.set(input.card.cardId, cachedCard);
    try {
      const bindings = readAudioBindings(input.card.metadata);
      const questionMissing = input.card.questionText.trim().length === 0;
      const questionInput = {
        sessionId: input.sessionId,
        cardId: input.card.cardId,
        slot: 'questionSource' as const,
        writeMode: 'append' as const,
      };
      if (
        questionMissing &&
        bindings.questionSource.some(
          segment => segment.transcription?.status === 'ready'
        )
      ) {
        await this.service.restoreReadyTextInSlot(questionInput);
      }
      if (this.deps.isCancellationRequested(input.sessionId)) return;
      if (
        questionMissing &&
        bindings.questionSource.some(
          segment => segment.transcription?.status !== 'ready'
        )
      ) {
        await this.service.transcribePendingInSlot({
          sessionId: input.sessionId,
          cardId: input.card.cardId,
          slot: 'questionSource',
          writeMode: 'append',
        });
      }
      if (this.deps.isCancellationRequested(input.sessionId)) return;
      const latest = this.getCard(input.sessionId, input.card.cardId);
      const candidateText = latest?.metadata?.candidateAnswerText;
      const latestBindings = readAudioBindings(
        latest?.metadata ?? input.card.metadata
      );
      const candidateMissing =
        typeof candidateText !== 'string' || candidateText.trim().length === 0;
      const candidateInput = {
        sessionId: input.sessionId,
        cardId: input.card.cardId,
        slot: 'candidateAnswerSource' as const,
        writeMode: 'append' as const,
      };
      if (
        candidateMissing &&
        latestBindings.candidateAnswerSource.some(
          segment => segment.transcription?.status === 'ready'
        )
      ) {
        await this.service.restoreReadyTextInSlot(candidateInput);
      }
      if (this.deps.isCancellationRequested(input.sessionId)) return;
      if (
        candidateMissing &&
        latestBindings.candidateAnswerSource.some(
          segment => segment.transcription?.status !== 'ready'
        )
      ) {
        await this.service.transcribePendingInSlot({
          sessionId: input.sessionId,
          cardId: input.card.cardId,
          slot: 'candidateAnswerSource',
          writeMode: 'append',
        });
      }
    } finally {
      this.cardSnapshots.delete(input.card.cardId);
    }
  }

  private requireService(): BoundAudioTranscriptionService {
    if (!this.service) throw { code: 'provider_not_configured' };
    return this.service;
  }

  private async persistCardUpdate(
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 音频领域产生的卡片补丁。 */
    patch: InterviewCardUpdate
  ): Promise<void> {
    await this.deps.persistCardUpdate(sessionId, cardId, patch);
    const cached = this.cardSnapshots.get(cardId);
    if (!cached) return;
    this.cardSnapshots.set(cardId, {
      ...cached,
      ...patch,
      metadata: patch.metadata
        ? { ...(cached.metadata ?? {}), ...patch.metadata }
        : cached.metadata,
    });
  }

  private async synchronizeText(
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 已被机器文本更新的问题或回答槽。 */
    slot: AudioBindingSlot
  ): Promise<void> {
    const card = this.getCard(sessionId, cardId);
    if (!card) return;
    if (slot === 'questionSource') {
      await this.deps.synchronizeQuestionText(
        sessionId,
        cardId,
        card.questionText
      );
      return;
    }
    const text = card.metadata?.candidateAnswerText;
    if (typeof text === 'string') {
      await this.deps.synchronizeCandidateAnswer(sessionId, cardId, text);
    }
  }
}
