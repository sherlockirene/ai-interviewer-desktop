// 绑定音频的单片转写、串行批量、持久化和安全文本聚合服务。
import type {
  InterviewCard,
  InterviewCardUpdate,
} from 'shared/interview-replay/types';
import {
  STT_REPLAY_AUDIO_EXECUTION_REQUIREMENT,
  type SttCapabilityRequirement,
  type SttCapabilityRoute,
} from 'shared/stt/capabilityRoute';
import type { SttFileTranscriptionSession } from 'shared/stt/fileTranscription';
import type { SttListenConfig } from 'shared/stt/types';

import {
  type AudioBindingSegment,
  type AudioBindingSlot,
  type BoundAudioTextProvenance,
  type BoundAudioTranscriptionState,
  mergeAudioBinding,
  readAudioBindings,
} from '../audioBindings';

/** 单片或单槽批量转写的目标。 */
export type BoundAudioTranscriptionInput = {
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 目标卡片 ID。 */
  cardId: string;
  /** 问题来源或候选人回答来源槽。 */
  slot: AudioBindingSlot;
  /** 单片转写时指定的片段 ID。 */
  segmentId?: string;
  /** fill_missing 仅安全填空；append 表示用户明确要求写入文本区。 */
  writeMode?: 'fill_missing' | 'append';
  /** 是否忽略已有 ready 缓存并强制重新调用当前语音识别 provider。 */
  forceProvider?: boolean;
};

/** 绑定音频转写服务依赖。 */
export type BoundAudioTranscriptionServiceDeps = {
  /** 每次持久化前重读最新卡片。 */
  getCard: (
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string
  ) => InterviewCard | undefined;
  /** 持久化卡片补丁。 */
  updateCard: (
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 只包含本次领域变化的补丁。 */
    patch: InterviewCardUpdate
  ) => Promise<void>;
  /** 返回实时 STT 生命周期；只有 idle 可启动文件任务。 */
  getSttStatus: () => 'idle' | 'starting' | 'listening' | 'stopping';
  /** 根据复盘业务的执行意图返回本次文件转写任务的冻结 STT 路由。 */
  getRoute: (
    /** 中文：本次复盘保存音频任务可接受的执行形态优先级。 */
    requirement: SttCapabilityRequirement
  ) => SttCapabilityRoute | null;
  /** 冻结当前 provider 的非敏感执行配置。 */
  getListenConfig: () => SttListenConfig | undefined;
  /** 通过 facade 创建真正可取消的文件任务。 */
  transcribeBoundAudio: (
    /** 已关闭音频文件的冻结请求。 */
    input: {
      requestId: string;
      /** 中文：当前片段所属的业务会话隔离键。 */
      scopeKey?: string;
      storageRef: string;
      /** 中文：本次文件任务启动时冻结的来源、模型和选择身份。 */
      route: SttCapabilityRoute;
      language?: string;
      listenConfig?: SttListenConfig;
    }
  ) => SttFileTranscriptionSession;
  /** 当前时间函数。 */
  now: () => number;
  /** 为片段生成稳定且唯一的请求 ID。 */
  nextRequestId: (
    /** 当前片段 ID。 */
    segmentId: string
  ) => string;
  /** 仅在目标文本安全变化后复用现有 stale 传播入口。 */
  onTextSynchronized: (
    /** 当前会话 ID。 */
    sessionId: string,
    /** 目标卡片 ID。 */
    cardId: string,
    /** 被机器文本更新的槽。 */
    slot: AudioBindingSlot
  ) => Promise<void>;
  /** 将任务状态发布给应用 ViewState；缺失时仅保留领域内状态。 */
  onStateChange?: (
    /** 不包含音频和转写正文的任务状态快照。 */
    state: BoundAudioTranscriptionState
  ) => void;
};

type ActiveTask = {
  /** 本轮任务令牌，用于拒绝取消后的迟到结果。 */
  token: symbol;
  /** 当前音频任务所属的面试会话 ID，用于按会话定向取消。 */
  sessionId: string;
  /** 当前 provider session 的真正取消入口。 */
  session?: SttFileTranscriptionSession;
  /** 用户是否已取消本轮任务。 */
  cancelled: boolean;
};

const IDLE_STATE: BoundAudioTranscriptionState = {
  status: 'idle',
  completedSegments: 0,
  totalSegments: 0,
};

const stableTextHash = (text: string): string => {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
};

const findExactTextBlock = (currentText: string, blockText: string): number => {
  const block = blockText.trim();
  if (!block) return -1;
  let index = currentText.indexOf(block);
  while (index >= 0) {
    const end = index + block.length;
    const startsAtBoundary = index === 0 || currentText[index - 1] === '\n';
    const endsAtBoundary =
      end === currentText.length || currentText[end] === '\n';
    if (startsAtBoundary && endsAtBoundary) return index;
    index = currentText.indexOf(block, index + 1);
  }
  return -1;
};

const sortSegments = (segments: AudioBindingSegment[]) =>
  [...segments].sort(
    (left, right) =>
      left.capturedAt - right.capturedAt ||
      left.boundAt - right.boundAt ||
      left.segmentId.localeCompare(right.segmentId)
  );

const readProvenance = (
  /** 卡片 metadata。 */
  metadata: Record<string, unknown> | undefined,
  /** 需要读取来源记录的槽。 */
  slot: AudioBindingSlot
): BoundAudioTextProvenance | undefined => {
  const raw = metadata?.boundAudioTextProvenance;
  if (!raw || typeof raw !== 'object') return undefined;
  return (raw as Partial<Record<AudioBindingSlot, BoundAudioTextProvenance>>)[
    slot
  ];
};

const getErrorCode = (error: unknown): string => {
  if (error && typeof error === 'object') {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return 'transcription_failed';
};

/** 处理绑定音频文件转写，不承担 provider 或文件 IO。 */
export class BoundAudioTranscriptionService {
  private state: BoundAudioTranscriptionState = IDLE_STATE;
  private active: ActiveTask | null = null;

  public constructor(
    /** 状态、持久化、facade 和 stale 传播依赖。 */
    private readonly deps: BoundAudioTranscriptionServiceDeps
  ) {}

  public getState(): BoundAudioTranscriptionState {
    return this.state;
  }

  private setState(
    /** 下一份不可变任务状态快照。 */
    nextState: BoundAudioTranscriptionState
  ): void {
    this.state = nextState;
    this.deps.onStateChange?.(nextState);
  }

  public async transcribeSegment(
    /** 只处理指定 segmentId 的单片任务。 */
    input: BoundAudioTranscriptionInput & { segmentId: string }
  ): Promise<void> {
    await this.run(input, [input.segmentId]);
  }

  public async transcribePendingInSlot(
    /** 处理指定槽内所有尚未 ready 的片段。 */
    input: Omit<BoundAudioTranscriptionInput, 'segmentId'>
  ): Promise<void> {
    const card = this.requireReady(input);
    const ids = sortSegments(readAudioBindings(card.metadata)[input.slot])
      .filter(
        segment =>
          segment.transcription?.status !== 'ready' ||
          (input.writeMode === 'append' &&
            segment.transcription.textAppliedAt === undefined)
      )
      .map(segment => segment.segmentId);
    await this.run(input, ids);
  }

  /** 从已完成的片段转写重新聚合槽位文本，不再次调用 provider。 */
  public async restoreReadyTextInSlot(
    /** 需要恢复文本的会话、卡片与音频槽位。 */
    input: Omit<BoundAudioTranscriptionInput, 'segmentId'>
  ): Promise<void> {
    this.requireReady(input);
    await this.synchronizeText(input);
  }

  public cancel(
    /** 要取消的目标会话；省略时兼容原有的当前唯一任务取消行为。 */
    sessionId?: string
  ): void {
    if (!this.active) return;
    if (sessionId && this.active.sessionId !== sessionId) return;
    this.active.cancelled = true;
    this.active.session?.cancel();
  }

  private requireReady(
    /** 需要校验的卡片和槽位。 */
    input: Omit<BoundAudioTranscriptionInput, 'segmentId'>
  ): InterviewCard {
    if (this.deps.getSttStatus() !== 'idle') {
      throw { code: 'conflict', reason: 'stt_not_idle' };
    }
    if (this.active) {
      throw { code: 'conflict', reason: 'transcription_already_active' };
    }
    const card = this.deps.getCard(input.sessionId, input.cardId);
    if (!card) throw { code: 'not_found', reason: 'card_not_found' };
    return card;
  }

  private async run(
    /** 当前卡片和槽位快照。 */
    input: Omit<BoundAudioTranscriptionInput, 'segmentId'>,
    /** 需要严格串行处理的片段 ID。 */
    segmentIds: string[]
  ): Promise<void> {
    this.requireReady(input);
    const route = this.deps.getRoute(STT_REPLAY_AUDIO_EXECUTION_REQUIREMENT);
    if (!route) {
      throw { code: 'provider_not_configured' };
    }
    const active: ActiveTask = {
      token: Symbol('bound-audio'),
      sessionId: input.sessionId,
      cancelled: false,
    };
    this.active = active;
    this.setState({
      status: 'transcribing',
      operation: input.forceProvider ? 'retranscribe' : 'transcribe',
      cardId: input.cardId,
      slot: input.slot,
      completedSegments: 0,
      totalSegments: segmentIds.length,
    });
    try {
      for (const segmentId of segmentIds) {
        if (active.cancelled) break;
        await this.transcribeOne(input, segmentId, active, route);
        if (active.cancelled) break;
        this.setState({
          ...this.state,
          completedSegments: this.state.completedSegments + 1,
        });
      }
      if (this.active === active) this.setState(IDLE_STATE);
    } catch (error) {
      if (this.active === active) {
        this.setState({
          ...this.state,
          status: 'error',
          errorCode: getErrorCode(error),
        });
      }
      throw error;
    } finally {
      if (this.active === active) this.active = null;
    }
  }

  private async transcribeOne(
    /** 当前卡片和槽位快照。 */
    input: Omit<BoundAudioTranscriptionInput, 'segmentId'>,
    /** 当前片段 ID。 */
    segmentId: string,
    /** 当前批次任务令牌。 */
    active: ActiveTask,
    /** 中文：整批任务启动时冻结的 STT 路由。 */
    route: SttCapabilityRoute
  ): Promise<void> {
    const card = this.deps.getCard(input.sessionId, input.cardId);
    const segment = readAudioBindings(card?.metadata)[input.slot].find(
      item => item.segmentId === segmentId
    );
    if (!card || !segment) return;
    const previousTranscription = segment.transcription;
    const hasUsableCachedText = Boolean(segment.transcription?.text?.trim());
    if (
      segment.transcription?.status === 'ready' &&
      hasUsableCachedText &&
      !input.forceProvider
    ) {
      if (input.writeMode === 'append') {
        await this.appendSegmentText(input, segment);
      }
      return;
    }
    const providerId = route.providerId;
    await this.persistSegment(input, segment, {
      status: 'transcribing',
      providerId,
    });
    this.setState({ ...this.state, segmentId });
    const listenConfig = this.deps.getListenConfig();
    const session = this.deps.transcribeBoundAudio({
      requestId: this.deps.nextRequestId(segmentId),
      /** 中文：以复盘会话作为公共执行链的并发隔离范围。 */
      scopeKey: input.sessionId,
      storageRef: segment.storageRef,
      route,
      language: listenConfig?.language,
      ...(listenConfig ? { listenConfig } : {}),
    });
    active.session = session;
    try {
      const result = await session.result;
      if (active.cancelled) {
        await this.persistSegment(
          input,
          segment,
          input.forceProvider && previousTranscription?.status === 'ready'
            ? { ...previousTranscription, errorCode: 'cancelled' }
            : {
                status: 'error',
                providerId,
                errorCode: 'cancelled',
              }
        );
        return;
      }
      if (this.active?.token !== active.token) return;
      const text = result.text.trim();
      if (!text) {
        // 中文：空文本不是成功转写；禁止进入 ready/待写入状态并静默吞掉写入操作。
        throw { code: 'empty_transcript' };
      }
      await this.persistSegment(input, segment, {
        status: 'ready',
        providerId,
        text,
        completedAt: this.deps.now(),
        ...(input.forceProvider ? { textAppliedAt: undefined } : {}),
      });
      if (input.forceProvider && previousTranscription?.status === 'ready') {
        await this.applyRetranscribedText(
          input,
          segmentId,
          previousTranscription.text ?? ''
        );
      } else if (input.writeMode === 'append') {
        const latestSegment = readAudioBindings(
          this.deps.getCard(input.sessionId, input.cardId)?.metadata
        )[input.slot].find(item => item.segmentId === segmentId);
        if (latestSegment) await this.appendSegmentText(input, latestSegment);
      } else {
        await this.synchronizeText(input);
      }
    } catch (error) {
      if (active.cancelled) {
        await this.persistSegment(
          input,
          segment,
          input.forceProvider && previousTranscription?.status === 'ready'
            ? { ...previousTranscription, errorCode: 'cancelled' }
            : {
                status: 'error',
                providerId,
                errorCode: 'cancelled',
              }
        );
        return;
      }
      if (this.active?.token !== active.token) return;
      await this.persistSegment(
        input,
        segment,
        input.forceProvider && previousTranscription?.status === 'ready'
          ? { ...previousTranscription, errorCode: getErrorCode(error) }
          : {
              status: 'error',
              providerId,
              errorCode: getErrorCode(error),
            }
      );
      throw error;
    } finally {
      if (active.session === session) active.session = undefined;
    }
  }

  /** 在可证明安全时替换旧机器文本，否则保留用户编辑并等待手动写入。 */
  private async applyRetranscribedText(
    /** 当前卡片、槽位和强制重新识别参数。 */
    input: Omit<BoundAudioTranscriptionInput, 'segmentId'>,
    /** 已重新识别的片段 ID。 */
    segmentId: string,
    /** 本次重新识别前缓存的机器文本。 */
    previousText: string
  ): Promise<void> {
    const card = this.deps.getCard(input.sessionId, input.cardId);
    const latestSegment = readAudioBindings(card?.metadata)[input.slot].find(
      segment => segment.segmentId === segmentId
    );
    const nextSegmentText = latestSegment?.transcription?.text?.trim();
    if (
      !card ||
      !latestSegment ||
      latestSegment.transcription?.status !== 'ready' ||
      !nextSegmentText
    ) {
      return;
    }
    const currentText =
      input.slot === 'questionSource'
        ? card.questionText
        : typeof card.metadata?.candidateAnswerText === 'string'
          ? card.metadata.candidateAnswerText
          : '';
    const previousBlock = previousText.trim();
    const previousIndex = findExactTextBlock(currentText, previousBlock);
    const nextText =
      currentText.trim().length === 0
        ? nextSegmentText
        : previousIndex >= 0
          ? `${currentText.slice(0, previousIndex)}${nextSegmentText}${currentText.slice(previousIndex + previousBlock.length)}`
          : undefined;
    if (nextText === undefined) return;
    const metadata = mergeAudioBinding(card.metadata, input.slot, {
      ...latestSegment,
      transcription: {
        ...latestSegment.transcription,
        textAppliedAt: this.deps.now(),
      },
    });
    if (input.slot === 'candidateAnswerSource') {
      metadata.candidateAnswerText = nextText;
    }
    await this.deps.updateCard(input.sessionId, input.cardId, {
      ...(input.slot === 'questionSource' ? { questionText: nextText } : {}),
      metadata,
    });
    await this.deps.onTextSynchronized(
      input.sessionId,
      input.cardId,
      input.slot
    );
  }

  private async persistSegment(
    /** 当前卡片和槽位快照。 */
    input: Omit<BoundAudioTranscriptionInput, 'segmentId'>,
    /** 需要更新的片段事实。 */
    segment: AudioBindingSegment,
    /** 新的持久化转写状态。 */
    transcription: AudioBindingSegment['transcription']
  ): Promise<void> {
    const card = this.deps.getCard(input.sessionId, input.cardId);
    if (!card || !transcription) return;
    await this.deps.updateCard(input.sessionId, input.cardId, {
      metadata: mergeAudioBinding(card.metadata, input.slot, {
        ...segment,
        transcription,
      }),
    });
  }

  private async synchronizeText(
    /** 当前卡片和槽位快照。 */
    input: Omit<BoundAudioTranscriptionInput, 'segmentId'>
  ): Promise<void> {
    const card = this.deps.getCard(input.sessionId, input.cardId);
    if (!card) return;
    const ready = sortSegments(
      readAudioBindings(card.metadata)[input.slot]
    ).filter(segment => segment.transcription?.status === 'ready');
    const aggregate = ready
      .map(segment => segment.transcription?.text?.trim() ?? '')
      .filter(Boolean)
      .join('\n');
    if (!aggregate) return;
    const currentText =
      input.slot === 'questionSource'
        ? card.questionText
        : typeof card.metadata?.candidateAnswerText === 'string'
          ? card.metadata.candidateAnswerText
          : '';
    const previous = readProvenance(card.metadata, input.slot);
    const safeToWrite =
      currentText.trim().length === 0 ||
      (previous !== undefined &&
        stableTextHash(currentText) === previous.aggregateHash);
    if (!safeToWrite) return;
    const provenance: BoundAudioTextProvenance = {
      slot: input.slot,
      segmentIds: ready.map(segment => segment.segmentId),
      aggregateHash: stableTextHash(aggregate),
      updatedAt: this.deps.now(),
    };
    const bindings = readAudioBindings(card.metadata);
    const appliedAt = this.deps.now();
    const metadata = {
      ...(card.metadata ?? {}),
      ...(input.slot === 'candidateAnswerSource'
        ? { candidateAnswerText: aggregate }
        : {}),
      boundAudioTextProvenance: {
        ...((card.metadata?.boundAudioTextProvenance as object | undefined) ??
          {}),
        [input.slot]: provenance,
      },
      audioBindings: {
        ...bindings,
        [input.slot]: bindings[input.slot].map(segment =>
          segment.transcription?.status === 'ready'
            ? {
                ...segment,
                transcription: {
                  ...segment.transcription,
                  textAppliedAt: appliedAt,
                },
              }
            : segment
        ),
      },
    };
    await this.deps.updateCard(input.sessionId, input.cardId, {
      ...(input.slot === 'questionSource' ? { questionText: aggregate } : {}),
      metadata,
    });
    await this.deps.onTextSynchronized(
      input.sessionId,
      input.cardId,
      input.slot
    );
  }

  /** 将用户明确选择的单段转写追加到对应文本区，并保证重复操作幂等。 */
  private async appendSegmentText(
    /** 当前卡片、槽位和人工写回模式。 */
    input: Omit<BoundAudioTranscriptionInput, 'segmentId'>,
    /** 已完成转写且尚未写入文本区的片段。 */
    segment: AudioBindingSegment
  ): Promise<void> {
    const card = this.deps.getCard(input.sessionId, input.cardId);
    const latestSegment = readAudioBindings(card?.metadata)[input.slot].find(
      item => item.segmentId === segment.segmentId
    );
    const text = latestSegment?.transcription?.text?.trim();
    if (
      !card ||
      !latestSegment ||
      !text ||
      latestSegment.transcription?.status !== 'ready'
    ) {
      return;
    }
    const currentText =
      input.slot === 'questionSource'
        ? card.questionText
        : typeof card.metadata?.candidateAnswerText === 'string'
          ? card.metadata.candidateAnswerText
          : '';
    const alreadyPresent = findExactTextBlock(currentText, text) >= 0;
    // 中文：文本已经存在时仍需落库 textAppliedAt，否则 UI 永远停在“待写入”；
    // 内容本身保持不变，避免重复追加。
    const nextText = alreadyPresent
      ? currentText
      : currentText.trim()
        ? `${currentText.trimEnd()}\n${text}`
        : text;
    const metadata = mergeAudioBinding(card.metadata, input.slot, {
      ...latestSegment,
      transcription: {
        ...latestSegment.transcription,
        textAppliedAt: this.deps.now(),
      },
    });
    if (input.slot === 'candidateAnswerSource') {
      metadata.candidateAnswerText = nextText;
    }
    await this.deps.updateCard(input.sessionId, input.cardId, {
      ...(input.slot === 'questionSource' ? { questionText: nextText } : {}),
      metadata,
    });
    if (!alreadyPresent) {
      await this.deps.onTextSynchronized(
        input.sessionId,
        input.cardId,
        input.slot
      );
    }
  }
}
