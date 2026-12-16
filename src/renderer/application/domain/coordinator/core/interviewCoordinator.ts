import type { AiQuestionInput } from 'lib/ai/types';
import type { Logger } from 'lib/logger/Logger';
import type {
  SttListenConfig,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import type { InterviewCardRepository } from '../../../cards/InterviewCardRepository';
import type { SessionInterviewCardSource } from '../../../cards/SessionInterviewCardSource';
import type { AiSessionController } from '../../../controllers/AiSessionController';
import type { SttSessionController } from '../../../controllers/SttSessionController';
// interviewCoordinator encapsulates flow orchestration.
import type { InterviewViewState } from '../../../types/InterviewApplicationTypes';
import type { InterviewStrategyManager } from '../../strategy/interviewStrategyManager';
import {
  handleAcceptPendingQuestion,
  handleDismissPendingQuestion,
  handleSetPendingQuestion,
} from '../handlers/handlers';
import type { InterviewAiCoordinator } from '../handlers/interviewAiCoordinator';
import type { CardDeps } from '../handlers/interviewCoordinatorCards';
import {
  createCard,
  deleteCard,
  navigateNextCard,
  navigatePrevCard,
  selectCard,
  updateCard,
} from '../handlers/interviewCoordinatorCards';
import type { InterviewPendingQuestionManager } from '../handlers/interviewPendingQuestion';
import type { InterviewSttCoordinator } from '../handlers/interviewSttCoordinator';
import { mergeQuestionForAiRequest } from '../handlers/pendingQuestionMerge';
import type {
  CoordinatorDeps,
  SubscriptionManager,
} from '../state/interviewCoordinator.types';
import type { PendingDeps } from '../state/interviewCoordinatorPending';
import { createCoordinatorEffectBindings } from './coordinatorEffects';
import { createCoordinatorOrchestration } from './coordinatorOrchestration';
import {
  clearCoordinatorSttTranscript,
  runCoordinatorReset,
  undoCoordinatorSttAppend,
  updateCoordinatorSttConfig,
} from './coordinatorReset';
import {
  createCoordinatorRuntime,
  createCoordinatorRuntimeHelpers,
} from './coordinatorRuntime';
import { resolveAiTargetCardId } from './coordinatorTransitions';
import {
  buildCoordinatorMainScreenViewState,
  buildCoordinatorViewState,
} from './publicApi';

import {
  getCurrentSessionId,
  incrementAttemptOrPending,
  incrementSuccessOrPending,
} from '../../billing/sttBillingStorage';

const resolveAiInputImages = (
  aiInput?: AiQuestionInput
): string[] | undefined => {
  if (!aiInput?.inputEvidence?.length) {
    return undefined;
  }
  const refs = aiInput.inputEvidence
    .filter(
      (evidence): evidence is import('lib/ai/types').AiQuestionImageEvidence =>
        evidence.kind === 'image' &&
        typeof evidence.imageRef === 'string' &&
        evidence.imageRef.trim().length > 0
    )
    .map(evidence => evidence.imageRef.trim());
  if (refs.length === 0) {
    return undefined;
  }
  return [...new Set(refs)];
};

const buildAiInputFromImageRefs = (
  question: string,
  imageRefs: string[]
): AiQuestionInput | undefined => {
  if (!imageRefs.length) {
    return undefined;
  }
  return {
    question,
    inputEvidence: imageRefs.map(imageRef => ({
      kind: 'image' as const,
      mime: 'image/png' as const,
      source: 'upload' as const,
      imageRef,
    })),
  };
};

export class InterviewCoordinator {
  private readonly sttController: SttSessionController;
  private readonly aiController: AiSessionController;
  private readonly subscription: SubscriptionManager;
  private readonly strategyManager: InterviewStrategyManager;
  private readonly logger: Logger;
  private readonly runtimeState = createCoordinatorRuntime();
  private readonly runtimeHelpers;
  private readonly pendingQuestionManager: InterviewPendingQuestionManager;
  private readonly interviewCardRepository: InterviewCardRepository;
  private readonly sessionCardSource: SessionInterviewCardSource;
  private readonly streamingSession;
  private readonly sttCoordinator: InterviewSttCoordinator;
  private readonly aiCoordinator: InterviewAiCoordinator;
  private readonly cardDeps: CardDeps;
  private readonly pendingDeps: PendingDeps;
  private ensureSession?: () => Promise<string | null>;

  constructor(deps: CoordinatorDeps) {
    this.sttController = deps.sttController;
    this.aiController = deps.aiController;
    this.logger = deps.logger;
    this.subscription = deps.subscription;
    this.strategyManager = deps.strategyManager;
    this.interviewCardRepository = deps.interviewCardRepository;
    this.sessionCardSource = deps.sessionCardSource;
    this.ensureSession = deps.ensureSession;
    this.runtimeHelpers = createCoordinatorRuntimeHelpers({
      runtimeState: this.runtimeState,
      subscription: this.subscription,
    });
    const orchestration = createCoordinatorOrchestration({
      deps,
      subscription: this.subscription,
      createCardId: this.runtimeHelpers.createCardId,
      notifyViewState: this.runtimeHelpers.notifyViewState,
      ...createCoordinatorEffectBindings({
        setProductStatusOverride: status => {
          this.runtimeState.productStatusOverride = status;
        },
        setLastAutoTriggeredFinalText: value => {
          this.runtimeState.lastAutoTriggeredFinalText = value;
        },
        resetAutoTriggeredFinal: () => {
          this.runtimeState.lastAutoTriggeredFinalText = null;
        },
        onSttPartial: (text, options) => this.handleSttPartial(text, options),
        onSttFinal: (text, options) => this.handleSttFinal(text, options),
        onSttError: error => this.handleSttError(error),
      }),
    });
    this.pendingQuestionManager = orchestration.pendingQuestionManager;
    this.cardDeps = orchestration.cardDeps;
    this.pendingDeps = orchestration.pendingDeps;
    this.streamingSession = orchestration.streamingSession;
    this.sttCoordinator = orchestration.sttCoordinator;
    this.aiCoordinator = orchestration.aiCoordinator;
  }

  public getViewState(): InterviewViewState {
    return buildCoordinatorViewState({
      sttController: this.sttController,
      aiController: this.aiController,
      productStatusOverride: this.runtimeState.productStatusOverride,
      pendingQuestionManager: this.pendingQuestionManager,
    });
  }

  /**
   * 中文：返回 MainScreen 专用低频视图；流式正文由请求作用域叶子订阅，
   * 不通过主屏完整 ViewState 传播。
   */
  public getMainScreenViewState(): InterviewViewState {
    return buildCoordinatorMainScreenViewState({
      sttController: this.sttController,
      aiController: this.aiController,
      productStatusOverride: this.runtimeState.productStatusOverride,
      pendingQuestionManager: this.pendingQuestionManager,
    });
  }

  public resetAutoTriggeredFinalText(): void {
    this.runtimeState.lastAutoTriggeredFinalText = null;
  }

  public handleSttPartial(
    text: string,
    options?: {
      /** 中文：是否替换当前临时识别文本。 */
      replace?: boolean;
      /** 中文：文本所属的通用 STT 分段身份。 */
      segmentIdentity?: SttTranscriptSegmentIdentity;
    }
  ): void {
    this.sttCoordinator.handleSttPartial(text, options);
  }

  public handleSttFinal(
    text: string,
    options?: Parameters<InterviewSttCoordinator['handleSttFinal']>[1]
  ): void {
    this.sttCoordinator.handleSttFinal(text, options);
  }

  public handleSttError(error: unknown): void {
    this.sttCoordinator.handleSttError(error);
  }

  public async handleSttStart(): Promise<void> {
    await this.sttCoordinator.handleSttStart();
  }

  public async handleSttStop(): Promise<void> {
    await this.sttCoordinator.handleSttStop();
  }

  public async handleSttCommitWindow(): Promise<void> {
    await this.sttCoordinator.handleSttCommitWindow();
  }

  public async handleSttDebugRefineWindow(): Promise<void> {
    await this.sttCoordinator.handleSttDebugRefineWindow();
  }

  public async handleSttPreviewWindow(input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }): Promise<void> {
    await this.sttCoordinator.handleSttPreviewWindow(input);
  }

  public handleSttWindowBufferedSec(value: number): void {
    this.sttCoordinator.handleSttWindowBufferedSec(value);
  }

  public updateMemoryDeps(
    memoryProvider: CoordinatorDeps['memoryProvider'],
    contextAssembler: CoordinatorDeps['contextAssembler']
  ): void {
    this.aiCoordinator.updateMemoryDeps(memoryProvider, contextAssembler);
  }

  /**
   * Sets the ensureSession callback for live interview mode.
   * Called by React layer after replay service is initialized.
   */
  public setEnsureSession(callback: () => Promise<string | null>): void {
    this.ensureSession = callback;
  }

  public async handleAiRequest(
    question: string,
    cardId?: string,
    aiInput?: AiQuestionInput,
    retryContext?: import(
      '../../../types/InterviewApplicationTypes'
    ).AiRetryContext
  ): Promise<void> {
    let resolvedQuestion = question;
    if (
      this.sttCoordinator.getCurrentSttSessionMode() ===
        'sentence_window_commit' &&
      this.sttController.getState().status === 'listening'
    ) {
      const committedBufferedSec =
        this.sttController.getState().windowBufferedSec ?? 0;
      const committedText = await this.sttCoordinator.commitWindowNow();
      if (committedText === undefined) {
        this.sttController.setCommitFailed(true);
        throw { code: 'retryable', reason: 'stt_commit_window_failed' };
      }
      if (committedText?.trim()) {
        // === 计费：increment attempt + success (only when STT text was actually committed) ===
        const sessionId = getCurrentSessionId();
        incrementAttemptOrPending(sessionId);
        incrementSuccessOrPending(sessionId, committedBufferedSec);
        // ================================
        resolvedQuestion = mergeQuestionForAiRequest({
          currentQuestion: question,
          committedText,
          source: this.pendingQuestionManager.getPendingQuestion()?.source,
        });
      }
    }

    // === 实时模式：未选中 session 时，委托应用层创建 session ===
    // ensureSession 会调用 replay 系统创建 session → 设置 selectedSessionId
    // → React useEffect 触发 → flushPendingBilling（由 useEffect 处理）
    // 同时保留返回值，确保本次 QA 请求的生命周期作用域立即绑定到新会话。
    let effectiveSessionId =
      retryContext?.sessionId ?? getCurrentSessionId() ?? undefined;
    if (!effectiveSessionId) {
      effectiveSessionId = (await this.ensureSession?.()) ?? undefined;
    }
    // ================================================================

    const directInputImages = resolveAiInputImages(aiInput);
    const targetCardId =
      resolveAiTargetCardId(resolvedQuestion, cardId, directInputImages, {
        interviewCardRepository: this.interviewCardRepository,
        sessionCardSource: this.sessionCardSource,
        createCardId: this.runtimeHelpers.createCardId,
        notifyViewState: this.runtimeHelpers.notifyViewState,
      }) ?? this.runtimeHelpers.createCardId();
    const persistedInputImages =
      this.sessionCardSource.getById(targetCardId)?.inputImages;
    const inputImages = directInputImages ?? persistedInputImages;
    const effectiveAiInput =
      aiInput ??
      (inputImages
        ? buildAiInputFromImageRefs(resolvedQuestion, inputImages)
        : undefined);
    const effectiveRetryContext = effectiveSessionId
      ? { ...retryContext, sessionId: effectiveSessionId }
      : retryContext;
    await this.aiCoordinator.handleAiRequest(
      resolvedQuestion,
      targetCardId,
      effectiveAiInput,
      effectiveRetryContext
    );
  }

  public handleAiCancel(): void {
    this.aiCoordinator.handleAiCancel();
  }

  public async handleReset(): Promise<void> {
    await runCoordinatorReset({
      aiCoordinator: this.aiCoordinator,
      pendingQuestionManager: this.pendingQuestionManager,
      sttCoordinator: this.sttCoordinator,
    });
  }

  public async handleResetStt(): Promise<void> {
    await this.sttCoordinator.handleResetStt();
  }

  public handleResetAi(): void {
    this.aiCoordinator.handleResetAi();
  }

  public handleToggleQuestionFormat(): void {
    this.sttCoordinator.handleToggleQuestionFormat();
  }

  /**
   * Updates the pending question text from explicit user actions.
   */
  public handleSetPendingQuestion(text: string, source: 'user'): void {
    handleSetPendingQuestion(text, source, this.pendingDeps);
  }

  /**
   * Accepts the pending question and clears it from the buffer.
   */
  public handleAcceptPendingQuestion(
    mode: 'create' | 'reuse' = 'create',
    /** 中文：提交开始时捕获的 Pending 时间戳；用于忽略迟到的旧接受动作。 */
    expectedTimestamp?: number
  ): void {
    handleAcceptPendingQuestion(mode, expectedTimestamp, this.pendingDeps);
  }

  /**
   * Dismisses the pending question without affecting other state.
   */
  public handleDismissPendingQuestion(
    /** 中文：提交开始时捕获的 Pending 时间戳；用于忽略迟到的旧清理动作。 */
    expectedTimestamp?: number
  ): void {
    handleDismissPendingQuestion(expectedTimestamp, this.pendingDeps);
  }

  /** 中文：在业务请求开始前建立 STT 问题边界，避免旧分段迟到回写下一题。 */
  public preparePendingQuestionForSend(
    /** 中文：发送瞬间捕获的 Pending 时间戳。 */
    expectedTimestamp?: number
  ): Promise<void> {
    return this.sttCoordinator.preparePendingQuestionForSend(expectedTimestamp);
  }

  /**
   * Clears STT transcript buffers and append context after user submission.
   */
  public async handleClearSttTranscript(): Promise<void> {
    await clearCoordinatorSttTranscript({
      pendingQuestionManager: this.pendingQuestionManager,
      sttCoordinator: this.sttCoordinator,
    });
  }

  /**
   * Undoes the last STT append without affecting user edits.
   */
  public handleUndoSttAppend(): void {
    undoCoordinatorSttAppend({
      pendingQuestionManager: this.pendingQuestionManager,
      sttCoordinator: this.sttCoordinator,
    });
  }

  public createCard(questionText: string): string {
    return createCard(questionText, this.cardDeps);
  }

  public deleteCard(cardId: string): void {
    deleteCard(cardId, this.cardDeps);
  }

  public updateCard(
    cardId: string,
    questionText?: string,
    answerText?: string
  ): void {
    updateCard(cardId, questionText, answerText, this.cardDeps);
  }

  public navigatePrevCard(): void {
    navigatePrevCard(this.cardDeps);
  }

  public navigateNextCard(): void {
    navigateNextCard(this.cardDeps);
  }

  public selectCard(cardId: string): void {
    selectCard(cardId, this.cardDeps);
  }

  public async updateSttConfig(config: SttListenConfig): Promise<void> {
    await updateCoordinatorSttConfig({
      sttCoordinator: this.sttCoordinator,
      config,
    });
  }

  public startStreamingSession(): void {
    const route = this.sttCoordinator.getCurrentSttRoute();
    if (!route) {
      this.logger.warn('stt.streaming.start_without_active_route');
      return;
    }
    this.streamingSession.start(route);
  }

  public async stopStreamingSession(): Promise<void> {
    await this.streamingSession.stop();
  }

  public getSttCoordinator(): InterviewSttCoordinator {
    return this.sttCoordinator;
  }

  /**
   * Returns the STT session controller for replay overlay billing checks.
   */
  public getSttController(): SttSessionController {
    return this.sttController;
  }

  /**
   * Returns the strategy manager for replay overlay STT mode checks.
   */
}
