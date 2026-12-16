// InterviewReplayService orchestrates replay list and detail state.

import type { NextQuestionGenerationIntent } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import type { NextQuestionDifficulty } from 'lib/ai/taskSpecs/nextQuestionContext';
import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { MemoryWriteService } from 'renderer/application/domain/memory/MemoryWriteService';
import {
  type SessionReviewCoverageDecision,
  type SessionReviewCoverageMode,
  buildSessionReviewCoverageDecision,
  isIntervieweeCardReviewReady,
  isInterviewerCardAssessmentReady,
} from 'renderer/application/domain/replay/sessionReviewCoverage/sessionReviewCoverage';
import { buildInterviewAnswerRequestMeta } from 'renderer/application/flows/ai/aiRequestMeta';
import { cancelUnifiedAiRequest } from 'renderer/application/flows/ai/cancelUnifiedAiRequest';
import type { CardReviewMetadata } from '../../review/types';
import type {
  InterviewReplayViewState,
  SessionReviewProgressPhase,
} from 'renderer/application/types/InterviewReplayTypes';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type {
  InterviewCard,
  InterviewCardUpdate,
  InterviewSession,
  InterviewSessionUpdate,
  ReplayCardDetail,
} from 'shared/interview-replay/types';

import type { InterviewMode } from '../../../interviewMode/interviewModeTypes';
import { ReplayAudioBindingService } from '../../audio/ReplayAudioBindingService';
import {
  ReplayAudioEvidenceService,
  type ReplayAudioSubmitDestination,
  type ReplayAudioSubmitSnapshot,
  type ReplaySubmittedAudioSegments,
} from '../../audio/ReplayAudioEvidenceService';
import type {
  AudioBindingSlot,
  BindAudioSegmentResult,
  BindLocalAudioSegmentResult,
  BoundAudioTranscriptionState,
  CapturedAudioSegmentInput,
  LocalAudioSegmentInput,
} from '../../audioBindings';
import { createFallbackLogger } from '../../commands/replayServiceCommands';
import {
  loadMoreCards as loadMoreCardsImpl,
  loadMoreSessions as loadMoreSessionsImpl,
} from '../../crud/read/replayCrud.read';
import type { InterviewSessionDraft } from '../../crud/write/replayCrud.write';
import {
  recoverInterruptedCardMetadata,
  recoverInterruptedSessionMetadata,
} from '../../interruptedGenerationRecovery';
import { buildCardReviewInput } from '../../review/reviewInput';
import { markCardReviewStaleIfInputChanged } from '../../review/reviewMetadata';
import type { ReplayAiRuntime } from '../ai/replayAiRuntime';
import {
  ReplayBoundAudioTranscriptionCoordinator,
  type ReplayBoundAudioTranscriptionRuntime,
} from '../audio/ReplayBoundAudioTranscriptionCoordinator';
import { ReplayInterviewerReviewCoordinator } from '../interviewerReview/ReplayInterviewerReviewCoordinator';
import { ReplayMutationCoordinator } from '../mutation/ReplayMutationCoordinator';
import {
  type ReplayStateStore,
  type ReplayViewStateListener,
  createReplayStateStore,
} from '../read/interviewReplayState';
import {
  ReplayReviewCoordinator,
  type ReplayReviewCoordinatorConfig,
} from '../review/ReplayReviewCoordinator';
import { exportReplaySessionToMemory } from '../write/replayWriteModel';
import {
  createReplayCardFacade,
  createReplaySessionFacade,
} from './replayServiceFacades';

export type { InterviewSessionDraft, ReplayViewStateListener };

/**
 * File Size and Split Recommendation
 * 当前文件是 replay 公开门面，新增首题入口仅做协调器转发。建议后续把音频命令、
 * 复盘命令和 CRUD 门面分别迁到 facade/commands 下，继续由
 * InterviewReplayService 作为唯一公开入口，避免调用方感知拆分。
 */

/**
 * Orchestrates interview replay data fetching and view state updates.
 */
export class InterviewReplayService {
  private readonly facade: InterviewReplayFacade;
  private readonly logger: Logger;
  private readonly state: ReplayStateStore;
  private readonly ai?: ReplayAiRuntime;
  private readonly memoryWriteService?: MemoryWriteService;
  private readonly getMemoryWriteService?: () => MemoryWriteService | undefined;
  private readonly interviewerReviewCoordinator: ReplayInterviewerReviewCoordinator;
  private readonly replayAudioBindingService: ReplayAudioBindingService;
  private readonly replayAudioEvidenceService: ReplayAudioEvidenceService;
  private readonly boundAudioTranscriptionCoordinator: ReplayBoundAudioTranscriptionCoordinator;
  private readonly replayReviewCoordinator: ReplayReviewCoordinator;
  private readonly mutationCoordinator: ReplayMutationCoordinator;
  private readonly recoveredInterruptedSessionIds = new Set<string>();
  private readonly sessionFacade;
  private readonly cardFacade;

  constructor(config: {
    facade: InterviewReplayFacade;
    logger?: Logger;
    ai?: ReplayAiRuntime;
    memoryWriteService?: MemoryWriteService;
    /** 中文：在真正导出时取得当前设置对应的 MemoryWriteService。 */
    getMemoryWriteService?: () => MemoryWriteService | undefined;
    reviewBatchRunner?: ReplayReviewCoordinatorConfig['reviewBatchRunner'];
    /** 可选绑定音频转写端口；缺失时保留稳定的不可用错误。 */
    boundAudioTranscription?: ReplayBoundAudioTranscriptionRuntime;
  }) {
    this.facade = config.facade;
    this.logger = config.logger ?? createFallbackLogger();
    this.state = createReplayStateStore();
    this.ai = config.ai;
    this.memoryWriteService = config.memoryWriteService;
    this.getMemoryWriteService = config.getMemoryWriteService;
    this.sessionFacade = createReplaySessionFacade({
      facade: this.facade,
      logger: this.logger,
      state: this.state,
    });
    this.cardFacade = createReplayCardFacade({
      facade: this.facade,
      logger: this.logger,
      state: this.state,
    });
    this.mutationCoordinator = new ReplayMutationCoordinator({
      facade: this.facade,
      logger: this.logger,
      state: this.state,
      persistSessionUpdate: (sessionId, patch, commitContext) =>
        this.sessionFacade.updateSession(sessionId, patch, commitContext),
      persistCardUpdate: (sessionId, cardId, patch, commitContext) =>
        this.cardFacade.updateCard(sessionId, cardId, patch, commitContext),
      getCard: (sessionId, cardId) => this.getBoundAudioCard(sessionId, cardId),
      markInterviewerSessionReviewStale: sessionId =>
        this.interviewerReviewCoordinator.markSessionReviewStale(sessionId),
      markCandidateSessionReviewStale: sessionId =>
        this.replayReviewCoordinator.markSessionReviewStale(sessionId),
    });
    this.replayAudioBindingService = new ReplayAudioBindingService({
      getSession: sessionId =>
        this.viewState.selectedSession?.id === sessionId
          ? this.viewState.selectedSession
          : undefined,
      getCard: (sessionId, cardId) =>
        this.viewState.cards.find(
          card => card.interviewId === sessionId && card.cardId === cardId
        ),
      updateCard: (sessionId, cardId, patch) =>
        this.persistCardUpdate(sessionId, cardId, patch),
      updateSession: (sessionId, patch) => this.updateSession(sessionId, patch),
      now: () => Date.now(),
      logger: this.logger,
    });
    this.replayAudioEvidenceService = new ReplayAudioEvidenceService({
      bindAudioSegment: input =>
        this.replayAudioBindingService.bindCaptured(input),
      logger: this.logger,
    });
    this.boundAudioTranscriptionCoordinator =
      new ReplayBoundAudioTranscriptionCoordinator({
        transcription: config.boundAudioTranscription,
        getVisibleCard: (sessionId, cardId) =>
          this.viewState.cards.find(
            card => card.cardId === cardId && card.interviewId === sessionId
          ),
        persistCardUpdate: (sessionId, cardId, patch) =>
          this.persistCardUpdate(sessionId, cardId, patch),
        synchronizeQuestionText: async (sessionId, cardId, text) => {
          await this.updateCard(sessionId, cardId, { questionText: text });
        },
        synchronizeCandidateAnswer: async (sessionId, cardId, text) => {
          await this.updateCandidateAnswer(
            sessionId,
            cardId,
            text,
            'audio_transcription'
          );
        },
        publishState: boundAudioTranscription => {
          this.state.setViewState({ boundAudioTranscription });
        },
        isCancellationRequested: (sessionId?: string) =>
          this.replayReviewCoordinator?.isCancellationRequested(sessionId) ||
          this.interviewerReviewCoordinator?.isCancellationRequested(sessionId),
      });
    this.replayReviewCoordinator = new ReplayReviewCoordinator({
      facade: this.facade,
      logger: this.logger,
      state: this.state,
      ai: config.ai,
      boundAudioTranscription: this.boundAudioTranscriptionCoordinator,
      updateCard: (sessionId, cardId, patch, commitContext) =>
        this.updateCard(sessionId, cardId, patch, commitContext),
      persistBatchCard: async (sessionId, cardId, patch, commitContext) => {
        if (commitContext) {
          await this.facade.updateCard(sessionId, cardId, patch, commitContext);
        } else {
          await this.facade.updateCard(sessionId, cardId, patch);
        }
      },
      updateSession: (sessionId, patch, commitContext) =>
        this.updateSession(sessionId, patch, commitContext),
      reviewBatchRunner: config.reviewBatchRunner,
    });
    this.interviewerReviewCoordinator = new ReplayInterviewerReviewCoordinator({
      logger: this.logger,
      state: this.state,
      ai: config.ai,
      boundAudioTranscription: this.boundAudioTranscriptionCoordinator,
      loadFullCards: sessionId => this.loadFullReviewCards(sessionId),
      persistCardUpdate: (sessionId, cardId, patch, commitContext) =>
        this.persistCardUpdate(sessionId, cardId, patch, commitContext),
      updateSession: (sessionId, patch, commitContext) =>
        this.updateSession(sessionId, patch, commitContext),
      createCardFromInput: input => this.cardFacade.createCardFromInput(input),
      generateAssessment: (sessionId, cardId) =>
        this.generateInterviewerAssessment(sessionId, cardId),
      cancelMockReview: (sessionId, cardId) => this.replayReviewCoordinator.cancelCardReview(cardId, sessionId),
      reviewMockCard: async (sessionId, cardId) => {
        const original = (await this.loadFullReviewCards(sessionId)).find(item => item.cardId === cardId);
        if (!original) throw new Error('mock_review_card_missing');
        await this.replayReviewCoordinator.generateMockCardReview(sessionId, original);
        const card = (await this.loadFullReviewCards(sessionId)).find(item => item.cardId === cardId);
        if (!card) throw new Error('mock_review_card_missing');
        const input = await buildCardReviewInput(card);
        const review = card.metadata?.review as CardReviewMetadata | undefined;
        if (review?.status !== 'ready' || review.inputHash !== input.inputHash) throw new Error('mock_review_not_ready');
        return review;
      },
    });
  }

  private get viewState(): InterviewReplayViewState {
    return this.state.getViewState();
  }

  private set viewState(next: InterviewReplayViewState) {
    this.state.setViewState(next);
  }

  /** 读取当前页卡片，或整轮音频补齐暂存的分页外卡片。 */
  private getBoundAudioCard(
    /** 当前面试会话 ID。 */
    sessionId: string,
    /** 需要读取的卡片 ID。 */
    cardId: string
  ): InterviewCard | undefined {
    return this.boundAudioTranscriptionCoordinator.getCard(sessionId, cardId);
  }

  /** 读取不受 UI 搜索和分页影响的完整卡片快照。 */
  private async loadFullReviewCards(
    /** 当前面试会话 ID。 */
    sessionId: string
  ): Promise<InterviewCard[]> {
    return this.mutationCoordinator.loadFullCards(sessionId);
  }

  /**
   * Reads the current replay view state snapshot.
   */
  public getViewState(): InterviewReplayViewState {
    return this.state.getViewState();
  }

  /** 中文：不受页面过滤及分页影响地读取请求卡片之前的短期上下文。 */
  public async listContextCardsBefore(
    /** 中文：请求所属会话。 */ sessionId: string,
    /** 中文：当前请求卡片。 */ cardId: string,
    /** 中文：历史轮数上限。 */ limit: number
  ): Promise<InterviewCard[]> {
    if (!this.facade.listContextCardsBefore)
      throw new Error('interview_replay_context_bridge_unavailable');
    return this.facade.listContextCardsBefore(sessionId, cardId, limit);
  }

  /** 中文：按请求固定的会话和卡片读取 AI 结果组装所需的稳定快照。 */
  public async getCardSnapshot(
    /** 中文：请求启动时捕获的面试会话 ID。 */
    sessionId: string,
    /** 中文：请求启动时捕获的稳定卡片 ID。 */
    cardId: string
  ): Promise<InterviewCard | undefined> {
    const currentCard = this.viewState.cards.find(
      card => card.interviewId === sessionId && card.cardId === cardId
    );
    if (currentCard) return currentCard;
    const cards = await this.loadFullReviewCards(sessionId);
    return cards.find(card => card.cardId === cardId);
  }

  /**
   * Subscribes to replay view state updates.
   */
  public subscribe(listener: ReplayViewStateListener): () => void {
    return this.state.subscribe(listener);
  }

  /**
   * Loads the interview session list based on the current query.
   */
  public async loadSessions(): Promise<void> {
    await this.sessionFacade.loadSessions();
  }

  /**
   * Creates a new interview session and selects it.
   */
  public async createSession(
    draft: InterviewSessionDraft = {}
  ): Promise<InterviewSession | null> {
    return this.sessionFacade.createSession(draft);
  }

  /**
   * Selects a session and loads its cards.
   */
  public async selectSession(sessionId: string): Promise<void> {
    await this.sessionFacade.selectSession(sessionId);
    this.interviewerReviewCoordinator.restoreFirstQuestionState(sessionId);
    if (!this.recoveredInterruptedSessionIds.has(sessionId)) {
      try {
        await this.recoverInterruptedGenerations(sessionId);
        this.recoveredInterruptedSessionIds.add(sessionId);
      } catch (error) {
        this.logger.warn('replay.generation.interrupted.recovery.failed', {
          sessionId,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  private async recoverInterruptedGenerations(
    sessionId: string
  ): Promise<void> {
    const session = this.viewState.selectedSession;
    if (!session || session.id !== sessionId) {
      return;
    }
    const now = Date.now();
    for (const card of this.viewState.cards) {
      const recovery = recoverInterruptedCardMetadata(card.metadata, now);
      if (recovery.changed) {
        await this.updateCard(sessionId, card.cardId, {
          metadata: recovery.metadata,
        });
      }
    }
    const sessionRecovery = recoverInterruptedSessionMetadata(
      session.metadata,
      now
    );
    if (sessionRecovery.changed) {
      await this.updateSession(sessionId, {
        metadata: sessionRecovery.metadata,
      });
    }
  }

  /**
   * Clears the active session selection and resets card state.
   */
  public deselectSession(): void {
    this.state.setViewState({
      selectedSessionId: null,
      selectedSession: null,
      cards: [],
      cardsTotalCount: 0,
      cardsHasMore: false,
      cardsStatus: 'idle',
      activeCardDetail: null,
      activeCardDetailStatus: 'idle',
    });
  }

  /**
   * Loads older cards (earlier in time) for the currently selected session.
   */
  public async loadMoreCards(): Promise<void> {
    await loadMoreCardsImpl({
      facade: this.facade,
      logger: this.logger,
      state: this.state,
    });
  }

  public async loadMoreSessions(): Promise<void> {
    await loadMoreSessionsImpl({
      facade: this.facade,
      logger: this.logger,
      state: this.state,
    });
  }

  /**
   * Updates the active session metadata and keeps list state in sync.
   */
  public async updateSession(
    sessionId: string,
    patch: InterviewSessionUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ): Promise<void> {
    await this.mutationCoordinator.updateSession(
      sessionId,
      patch,
      commitContext
    );
  }

  /**
   * Updates the active card content when editing in the replay view.
   */
  private async persistCardUpdate(
    /** 当前面试会话 ID。 */
    interviewId: string,
    /** 当前卡片 ID。 */
    cardId: string,
    /** 已完成业务状态派生的卡片补丁。 */
    patch: InterviewCardUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ): Promise<void> {
    await this.mutationCoordinator.persistCardUpdate(
      interviewId,
      cardId,
      patch,
      commitContext
    );
  }

  public async updateCard(
    interviewId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    /** AI 结果提交身份；普通用户编辑不传入。 */
    commitContext?: AiTaskCommitContext
  ): Promise<void> {
    await this.mutationCoordinator.updateCard(
      interviewId,
      cardId,
      patch,
      commitContext
    );
  }

  /**
   * Saves manually entered candidate answer text for a replay card.
   */
  public async updateCandidateAnswer(
    interviewId: string,
    cardId: string,
    text: string,
    source: 'manual' | 'capture_draft' | 'audio_transcription' = 'manual'
  ): Promise<void> {
    await this.mutationCoordinator.updateCandidateAnswer(
      interviewId,
      cardId,
      text,
      source
    );
  }

  /**
   * Binds finalized local audio to the active replay card without triggering STT.
   */
  public async bindLocalAudioSegment(input: {
    sessionId: string;
    activeCardId: string | null;
    mode: InterviewMode;
    segment: LocalAudioSegmentInput;
    now?: number;
  }): Promise<BindLocalAudioSegmentResult> {
    return this.replayAudioBindingService.bindLocal(input);
  }

  /**
   * 按音频物理来源和提交瞬间模式绑定已封存的双方音频。
   */
  public async bindAudioSegment(input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 提交瞬间解析出的目标卡片 ID。 */
    activeCardId: string | null;
    /** 提交瞬间的面试模式。 */
    mode: InterviewMode;
    /** 已包含 local/remote 来源的中性音频事实。 */
    segment: CapturedAudioSegmentInput;
    /** 测试或恢复流程注入的绑定时间。 */
    now?: number;
  }): Promise<BindAudioSegmentResult> {
    return this.replayAudioBindingService.bindCaptured(input);
  }

  /** 文本提交成功后，按提交开始时的快照绑定双方音频。 */
  public async bindSubmittedAudioEvidence(input: {
    /** 提交开始时冻结的会话、模式和旧 active card。 */
    snapshot: ReplayAudioSubmitSnapshot;
    /** 文本提交结果确定的新卡或当前卡。 */
    destination: ReplayAudioSubmitDestination;
    /** 同一提交边界封存的 local/remote 音频。 */
    segments: ReplaySubmittedAudioSegments;
  }): Promise<void> {
    await this.replayAudioEvidenceService.bindSubmitted(input);
  }

  /** 转写用户明确选择的一段已绑定音频。 */
  public async transcribeBoundAudioSegment(input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 目标卡片 ID。 */
    cardId: string;
    /** 问题来源或候选人回答来源槽。 */
    slot: AudioBindingSlot;
    /** 用户选择的片段 ID。 */
    segmentId: string;
  }): Promise<void> {
    await this.boundAudioTranscriptionCoordinator.transcribeSegment(input);
  }

  /** 忽略已有缓存，重新调用当前 provider 转写指定片段。 */
  public async retranscribeBoundAudioSegment(input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 目标卡片 ID。 */
    cardId: string;
    /** 问题来源或候选人回答来源槽。 */
    slot: AudioBindingSlot;
    /** 用户要求重新识别的片段 ID。 */
    segmentId: string;
  }): Promise<void> {
    await this.boundAudioTranscriptionCoordinator.retranscribeSegment(input);
  }

  /** 串行转写指定音频组中尚未成功的片段。 */
  public async transcribePendingBoundAudioInSlot(input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 目标卡片 ID。 */
    cardId: string;
    /** 问题来源或候选人回答来源槽。 */
    slot: AudioBindingSlot;
  }): Promise<void> {
    await this.boundAudioTranscriptionCoordinator.transcribePendingInSlot(
      input
    );
  }

  /** 真正取消当前绑定音频 provider 请求。 */
  public cancelBoundAudioTranscription(
    /** 要取消的目标会话；省略时兼容原有当前页面取消行为。 */
    sessionId?: string
  ): void {
    this.boundAudioTranscriptionCoordinator.cancel(sessionId);
  }

  /** 返回 UI 可观察的绑定音频转写进度。 */
  public getBoundAudioTranscriptionState(): BoundAudioTranscriptionState {
    return this.boundAudioTranscriptionCoordinator.getState();
  }

  /**
   * 将 session 中的未绑定 local 音频恢复到用户指定卡片。
   */
  public async rebindUnboundAudioSegment(input: {
    sessionId: string;
    cardId: string;
    segmentId: string;
    now?: number;
  }): Promise<BindLocalAudioSegmentResult | { kind: 'missing_target' }> {
    return this.replayAudioBindingService.rebind(input);
  }

  /**
   * Removes one persisted audio evidence segment from a replay card.
   */
  public async deleteAudioBindingSegment(input: {
    sessionId: string;
    cardId: string;
    slot: AudioBindingSlot;
    segmentId: string;
  }): Promise<void> {
    await this.replayAudioBindingService.deleteBinding(input);
  }

  /** 从会话待恢复列表移除一个音频片段。 */
  public async deleteUnboundAudioSegment(input: {
    /** 当前面试会话 ID。 */
    sessionId: string;
    /** 待删除片段 ID。 */
    segmentId: string;
  }): Promise<void> {
    await this.replayAudioBindingService.deleteUnbound(input);
  }

  /**
   * Generates or refreshes one card review through the configured review runner.
   */
  public async generateCardReview(
    interviewId: string,
    cardId: string,
    options?: { force: boolean }
  ): Promise<void> {
    await this.replayReviewCoordinator.generateCardReview(
      interviewId,
      cardId,
      options
    );
  }

  /** 恢复单卡复盘失败尝试，回到旧结果或空态。 */
  public async restoreCardReview(
    /** 中文：待恢复结果所属的面试会话 ID。 */
    sessionId: string,
    /** 中文：待恢复结果所属的卡片 ID。 */
    cardId: string
  ): Promise<void> {
    await this.replayReviewCoordinator.restoreCardReview(sessionId, cardId);
  }

  /**
   * Generates interviewer-mode candidate assessment for the current card.
   */
  public async generateInterviewerAssessment(
    sessionId: string,
    cardId: string
  ): Promise<void> {
    await this.interviewerReviewCoordinator.generateAssessment(
      sessionId,
      cardId
    );
  }

  /** 为面试官模式空会话生成第一道完整题目卡片。 */
  public async generateInterviewerFirstQuestion(
    /** 当前空面试会话 ID。 */ sessionId: string,
    /** 用户自由输入的可选出题方向。 */ userDirection?: string
  ): Promise<InterviewCard | null> {
    return this.interviewerReviewCoordinator.generateFirstQuestion(
      sessionId,
      userDirection
    );
  }

  /** 根据已保存的模拟回答生成下一题。 */
  public async generateMockNextQuestion(
    /** 模拟会话标识。 */ sessionId: string,
    /** 已回答题卡标识。 */ cardId: string
  ): Promise<InterviewCard | null> {
    return this.interviewerReviewCoordinator.generateMockNextQuestion(sessionId, cardId);
  }

  /** 保存实际回答并生成下一题，切换页面不影响该会话任务。 */
  public async submitMockAnswer(sessionId: string, cardId: string, answer: string): Promise<InterviewCard | null> {
    return this.interviewerReviewCoordinator.generateMockNextQuestion(sessionId, cardId, () => this.updateCandidateAnswer(sessionId, cardId, answer));
  }

  /** 中文：停止指定会话当前模拟题的 AI 请求。 */
  public cancelMockNextQuestion(sessionId: string, cardId: string): void {
    this.interviewerReviewCoordinator.cancelMockNextQuestion(sessionId, cardId);
  }

  /** 重新生成下一题草稿，并保留当前卡片已成功的单题评分。 */
  public async regenerateNextQuestionDraft(
    sessionId: string,
    cardId: string,
    /** 用户选择追问当前缺口或切换能力主题。 */
    nextQuestionIntent: NextQuestionGenerationIntent,
    /** 用户选择的面试难度。 */
    difficulty?: NextQuestionDifficulty
  ): Promise<void> {
    await this.interviewerReviewCoordinator.regenerateNextQuestion(
      sessionId,
      cardId,
      nextQuestionIntent,
      difficulty
    );
  }

  /** 精确取消当前卡片的单卡复盘或面试官评分请求。 */
  public cancelCardReviewGeneration(
    /** 当前生成中的卡片 ID。 */
    cardId: string,
    /** 当前面试模式；决定取消复盘还是面试官评分。 */
    mode: InterviewMode = 'interviewee',
    /** 中文：请求启动时捕获的会话 ID；缺省才读取当前页面会话。 */
    requestSessionId?: string | null
  ): void {
    if (mode === 'interviewee') {
      this.replayReviewCoordinator.cancelCardReview(cardId, requestSessionId);
      return;
    }
    this.interviewerReviewCoordinator.cancelCardGeneration(
      cardId,
      mode,
      requestSessionId
    );
  }

  /** 精确取消当前卡片正在执行的下一题换题请求。 */
  public cancelNextQuestionDraftGeneration(
    /** 当前生成下一题草稿的卡片 ID。 */
    cardId: string,
    /** 中文：请求启动时捕获的会话 ID；缺省才读取当前页面会话。 */
    requestSessionId?: string | null
  ): void {
    this.interviewerReviewCoordinator.cancelNextQuestion(
      cardId,
      requestSessionId
    );
  }

  /**
   * Generates interviewer-mode session review from ready candidate assessments.
   */
  public async generateInterviewerSessionReview(
    sessionId: string
  ): Promise<void> {
    this.interviewerReviewCoordinator.resetCancellation(sessionId);
    await this.interviewerReviewCoordinator.generateSessionReview(sessionId);
  }

  /**
   * 将缺失单题评分与整轮评分作为同一个可取消的全局任务执行。
   * @param sessionId 当前需要评分的面试会话 ID。
   */
  public async generateInterviewerSessionReviewWithMissing(
    /** 当前面试会话 ID。 */ sessionId: string,
    /** 失败后需要恢复的阶段；首次执行时省略。 */
    startPhase?: SessionReviewProgressPhase
  ): Promise<void> {
    this.interviewerReviewCoordinator.resetCancellation(sessionId);
    await this.interviewerReviewCoordinator.generateSessionReviewWithMissing(
      sessionId,
      startPhase
    );
  }

  /**
   * 将设置层重建后的记忆依赖传播到已创建的 replay Runtime。
   * 已启动请求保留各自的依赖快照，后续请求使用新依赖。
   */
  public updateMemoryDeps(
    /** 中文：设置层重新解析出的记忆 Provider。 */
    memoryProvider: MemoryProvider,
    /** 中文：设置层重新解析出的上下文组装器。 */
    contextAssembler: ContextAssembler
  ): void {
    if (!this.ai) return;
    this.ai.memoryProvider = memoryProvider;
    this.ai.contextAssembler = contextAssembler;
    this.replayReviewCoordinator.updateMemoryDeps(
      memoryProvider,
      contextAssembler
    );
    this.interviewerReviewCoordinator.updateMemoryDeps(
      memoryProvider,
      contextAssembler
    );
  }

  /**
   * Confirms interviewer-mode next-question draft and creates a new card.
   */
  public async confirmNextQuestionDraft(
    sessionId: string,
    sourceCardId?: string | null
  ): Promise<InterviewCard | null> {
    return this.interviewerReviewCoordinator.confirmNextQuestionDraft(
      sessionId,
      sourceCardId
    );
  }

  /**
   * Generates the selected session review by running card reviews sequentially.
   */
  public async generateSessionReview(
    /** 当前面试会话 ID。 */ sessionId: string,
    /** 失败后需要恢复的阶段；首次执行时省略。 */
    startPhase?: SessionReviewProgressPhase
  ): Promise<void> {
    this.replayReviewCoordinator.resetCancellation(sessionId);
    await this.replayReviewCoordinator.generateSessionReview(
      sessionId,
      startPhase
    );
  }

  /** 基于全部持久化卡片计算整轮复盘/评分前的结果与文本覆盖率。 */
  public async resolveSessionReviewCoverage(
    /** 当前面试会话 ID。 */ sessionId: string,
    /** 当前整轮动作所属模式。 */ mode: SessionReviewCoverageMode
  ): Promise<SessionReviewCoverageDecision> {
    const persistedCards = await this.facade.listFullCardsForExport(sessionId);
    const cards =
      mode === 'interviewee'
        ? await Promise.all(
            persistedCards.map(async card => {
              if (!isIntervieweeCardReviewReady(card)) return card;
              const input = await buildCardReviewInput(card);
              const review = card.metadata?.review;
              const reviewInputHash =
                typeof review === 'object' && review !== null
                  ? (review as { inputHash?: unknown }).inputHash
                  : undefined;
              if (
                typeof reviewInputHash === 'string' &&
                reviewInputHash === input.inputHash
              ) {
                return card;
              }
              return {
                ...card,
                metadata: markCardReviewStaleIfInputChanged(
                  card.metadata ?? {},
                  input.inputHash
                ),
              };
            })
          )
        : persistedCards;
    return buildSessionReviewCoverageDecision({
      mode,
      cards,
      isCardReady:
        mode === 'interviewer'
          ? isInterviewerCardAssessmentReady
          : isIntervieweeCardReviewReady,
    });
  }

  /**
   * 仅使用已完成单卡复盘直接汇总整轮结果，不触发缺失卡片的 AI 请求。
   */
  public async generateSessionReviewDirectly(sessionId: string): Promise<void> {
    this.replayReviewCoordinator.resetCancellation(sessionId);
    await this.replayReviewCoordinator.generateSessionReviewDirectly(sessionId);
  }

  /** 恢复整轮复盘失败尝试，回到旧报告或空态。 */
  public async restoreSessionReview(
    /** 中文：待恢复结果所属的面试会话 ID。 */
    sessionId: string
  ): Promise<void> {
    await this.replayReviewCoordinator.restoreSessionReview(sessionId);
  }

  /**
   * Cancels the current review batch if the runner supports cancellation.
   */
  public cancelReviewGeneration(
    /** 要取消的目标会话；缺省时使用当前页面会话。 */
    sessionId?: string,
    /** 中文：只取消当前 UI 模式对应的整轮任务，避免两种业务互相终止。 */
    mode: InterviewMode = 'interviewee'
  ): void {
    const targetSessionId =
      sessionId ?? this.viewState.selectedSessionId ?? undefined;
    if (mode === 'interviewer') {
      this.interviewerReviewCoordinator.cancel(targetSessionId);
      return;
    }
    this.replayReviewCoordinator.cancel(targetSessionId);
  }

  /**
   * Creates a new card and appends it to the active card list.
   */
  public async createCard(
    interviewId: string,
    questionText: string
  ): Promise<InterviewCard | null> {
    return this.cardFacade.createCard(interviewId, questionText);
  }

  /**
   * 永久删除卡片及其历次练习证据，并更新回放列表状态。
   */
  public async deleteCard(
    interviewId: string,
    cardId: string
  ): Promise<boolean> {
    return this.cardFacade.deleteCard(interviewId, cardId);
  }

  /**
   * Updates the session list query and refreshes the list.
   */
  public async setSessionQuery(query: string): Promise<void> {
    await this.sessionFacade.setSessionQuery(query);
  }

  /**
   * Deletes a single interview session and updates the view state.
   */
  public async deleteSession(sessionId: string): Promise<boolean> {
    return this.sessionFacade.deleteSession(sessionId);
  }

  /**
   * Deletes multiple sessions and updates the view state once.
   */
  public async deleteSessions(sessionIds: string[]): Promise<boolean> {
    return this.sessionFacade.deleteSessions(sessionIds);
  }

  /**
   * Updates the card search query and reloads cards for the active session.
   */
  public async setCardQuery(query: string): Promise<void> {
    await this.cardFacade.setCardQuery(query);
  }

  public async getCardDetail(
    interviewId: string,
    cardId: string,
    options?: { signal?: AbortSignal }
  ): Promise<ReplayCardDetail | null> {
    if (!this.facade.getCardDetail) {
      return null;
    }
    return this.facade.getCardDetail(interviewId, cardId, options);
  }

  /**
   * Exports the selected session cards into the interview knowledge base.
   *
   * Idempotency: this is treated as append-only. Re-exporting the same
   * session may write duplicate vectors; no de-duplication is enforced.
   */
  public async exportSelectedSessionToMemory(): Promise<void> {
    const viewState = this.viewState;
    let exportCards = viewState.cards;
    if (viewState.selectedSessionId) {
      try {
        exportCards = await this.facade.listFullCardsForExport(
          viewState.selectedSessionId,
          {
            query: viewState.cardQuery,
          }
        );
      } catch (error) {
        this.logger.warn('replay.export.cards.fetch.failed', {
          sessionId: viewState.selectedSessionId,
          error,
        });
      }
    }
    await exportReplaySessionToMemory({
      viewState: {
        ...viewState,
        cards: exportCards,
      },
      logger: this.logger,
      memoryWriteService:
        this.getMemoryWriteService?.() ?? this.memoryWriteService,
    });
  }

  /**
   * Cancels the active replay AI request if supported.
   */
  public cancelAnswer(
    /** 中文：目标卡片 ID；缺失时不允许猜测最近请求。 */
    cardId?: string | null,
    /** 中文：请求启动时捕获的会话 ID；缺省才回退到当前页面会话。 */
    requestSessionId?: string | null
  ): Promise<void> | void {
    if (!this.ai?.aiFacade) {
      return;
    }
    if (!cardId) {
      // 中文：没有请求所属卡片时无法确定取消目标，禁止误取消其他任务。
      return;
    }
    const sessionId =
      requestSessionId ?? this.viewState.selectedSessionId ?? undefined;
    const requestMeta = buildInterviewAnswerRequestMeta({
      requestId: 0,
      cardId,
      /** 中文：取消必须绑定当前复盘会话，避免同卡片 ID 跨会话互相取消。 */
      sessionId,
    });
    cancelUnifiedAiRequest({
      aiFacade: this.ai.aiFacade,
      reason: 'user_interrupt',
      scopeKey: requestMeta.scopeKey,
    });
  }
}
