import type { Logger } from 'lib/logger/Logger';
import type {
  AiServiceFacade,
  SttServiceFacade,
} from 'renderer/facade/domain/InterviewFacade';
import type { SttTranscriptSegmentIdentity } from 'shared/stt/types';
import { AiSessionController } from '../../controllers/AiSessionController';
import { SttSessionController } from '../../controllers/SttSessionController';
import type { SttStreamingMode } from '../../flows/shared/streamingFlow';
import type { QuestionFormatStrategy } from '../../mapping/questionFormat';
import type {
  AiTriggerStrategy,
  InterviewApplicationServiceOptions,
  MemoryConfig,
  SttAutoCommitConfig,
  ViewStateListener,
} from '../../state/interviewState';
// InterviewApplicationService orchestrates STT/AI via facade boundaries.
import type {
  InterviewUserAction,
  InterviewViewState,
} from '../../types/InterviewApplicationTypes';
import {
  type SttBillingSummary,
  getCurrentSessionId,
  loadBillingSummary,
  resetBillingSummary,
} from '../billing/sttBillingStorage';
import type { InterviewCoordinator } from '../coordinator/core/interviewCoordinator';
import { createStableMainScreenViewState } from '../coordinator/core/publicApi';
import type { InterviewSttCoordinator } from '../coordinator/handlers/interviewSttCoordinator';
import { executeUserAction } from '../intent/intentExecution';
import {
  logIgnoredIntent,
  logIntentReceived,
  logStateTransition,
} from '../intent/intentLogging';
import { createInterviewIntentHandlers } from '../intent/interviewIntentHandlers';
import {
  type StrategyDeps,
  applyAiRequestTimeout,
  applyAiTriggerStrategy,
  applyMemoryConfig,
  applyQuestionFormatStrategy,
  applySttAutoCommitConfig,
  applySttStreamingMode,
} from '../strategy/interviewStrategyApi';
import type { InterviewStrategyManager } from '../strategy/interviewStrategyManager';
import { createInterviewSubscriptionManager } from '../subscription/interviewSubscriptionManager';
import { resolveInterviewApplicationLogger } from './interviewApplicationLogger';
import { createInterviewApplicationWiring } from './interviewApplicationWiring';

/**
 * Dependencies for InterviewApplicationService.
 */
export interface InterviewApplicationServiceDeps {
  sttFacade: SttServiceFacade;
  aiFacade: AiServiceFacade;
  sttController?: SttSessionController;
  aiController?: AiSessionController;
  options?: InterviewApplicationServiceOptions;
}

/**
 * Coordinates user actions, async orchestration, and view state emission.
 */
export class InterviewApplicationService {
  private readonly subscription: ReturnType<
    typeof createInterviewSubscriptionManager
  >;
  private readonly strategyManager: InterviewStrategyManager;
  private readonly coordinator: InterviewCoordinator;
  private readonly logger: Logger;
  private readonly strategyDeps: StrategyDeps;
  /** 中文：主屏低频投影的稳定引用缓存，阻止无变化 AI 增量触发 React。 */
  private readonly stableMainScreenViewState =
    createStableMainScreenViewState();
  /** 中文：应用内所有 Live QA 请求共用的通用生命周期控制器。 */
  public readonly aiRequestController: ReturnType<
    AiSessionController['getRequestController']
  >;

  constructor(deps: InterviewApplicationServiceDeps) {
    this.logger = resolveInterviewApplicationLogger(deps.options?.logger);
    const aiController = deps.aiController ?? new AiSessionController();
    this.aiRequestController = aiController.getRequestController();
    this.subscription = createInterviewSubscriptionManager(() =>
      this.getViewState()
    );

    const wiring = createInterviewApplicationWiring({
      options: deps.options ?? {},
      logger: this.logger,
      sttFacade: deps.sttFacade,
      aiFacade: deps.aiFacade,
      sttController: deps.sttController ?? new SttSessionController(),
      aiController,
      subscription: this.subscription,
      startStreamingSession: () => this.startStreamingSession(),
      stopStreamingSession: () => this.stopStreamingSession(),
    });
    this.strategyManager = wiring.strategyManager;
    this.coordinator = wiring.coordinator;
    this.strategyDeps = wiring.strategyDeps;
  }

  /**
   * Returns the latest view state for rendering.
   */
  public getViewState(): InterviewViewState {
    return this.coordinator.getViewState();
  }

  /**
   * 中文：返回主屏专用低频状态；业务内部仍可通过 getViewState 获取完整领域状态。
   */
  public getMainScreenViewState(): InterviewViewState {
    return this.stableMainScreenViewState(
      this.coordinator.getMainScreenViewState()
    );
  }

  /**
   * Subscribes to view state changes for UI rendering.
   */
  public subscribe(listener: ViewStateListener): () => void {
    return this.subscription.subscribe(listener);
  }

  /**
   * 中文：订阅 MainScreen 低频视图投影，阻止 AI 流式正文进入主屏状态。
   *
   * @param listener 接收主屏生命周期、结构和终态结果的监听器。
   */
  public subscribeMainScreenState(listener: ViewStateListener): () => void {
    return this.subscription.subscribeSnapshot(
      () => this.getMainScreenViewState(),
      listener
    );
  }

  /**
   * Updates the streaming strategy without involving the UI layer.
   */
  public setSttStreamingMode(mode: SttStreamingMode): void {
    applySttStreamingMode(this.strategyDeps, mode);
  }

  /**
   * Updates the AI trigger strategy without involving the UI layer.
   */
  public setAiTriggerStrategy(strategy: AiTriggerStrategy): void {
    applyAiTriggerStrategy(this.strategyDeps, strategy);
  }

  /**
   * Updates the STT auto-commit tuning without changing stream logic.
   */
  public setSttAutoCommitConfig(config: SttAutoCommitConfig): void {
    applySttAutoCommitConfig(this.strategyDeps, config);
  }

  public updateMemoryDeps(
    memoryProvider: import(
      'lib/memory/contracts/MemoryProvider'
    ).MemoryProvider,
    contextAssembler: import(
      'lib/memory/contracts/ContextAssembler'
    ).ContextAssembler
  ): void {
    this.coordinator.updateMemoryDeps(memoryProvider, contextAssembler);
  }

  /**
   * Updates how questions should be formatted when requested.
   */
  public setQuestionFormatStrategy(strategy: QuestionFormatStrategy): void {
    applyQuestionFormatStrategy(this.strategyDeps, strategy);
  }

  /**
   * Updates the AI request timeout and records the change.
   */
  public setAiRequestTimeoutMs(value: number): void {
    applyAiRequestTimeout(this.strategyDeps, value);
  }

  /**
   * Updates memory assembly configuration.
   */
  public setMemoryConfig(config: MemoryConfig): void {
    applyMemoryConfig(this.strategyDeps, config);
  }

  /**
   * Handles UI user intents without propagating exceptions.
   */
  public async handleUserAction(action: InterviewUserAction): Promise<void> {
    const prevViewState = this.getViewState();
    await executeUserAction(
      action,
      prevViewState,
      createInterviewIntentHandlers(this.coordinator),
      {
        onIntentReceived: (intent, viewState) =>
          logIntentReceived(this.logger, intent, viewState),
        onIntentIgnored: (intent, result, viewState) =>
          logIgnoredIntent(this.logger, intent, result, viewState),
        onStateTransition: (intent, from, to) =>
          logStateTransition(this.logger, intent, from, to),
      },
      () => this.getViewState()
    );
  }

  /**
   * Receives partial STT updates from the capture pipeline.
   */
  public handleSttPartial(
    text: string,
    options?: {
      /** 中文：是否替换当前临时识别文本。 */
      replace?: boolean;
      /** 中文：文本所属的通用 STT 分段身份。 */
      segmentIdentity?: SttTranscriptSegmentIdentity;
    }
  ): void {
    this.coordinator.handleSttPartial(text, options);
  }

  /**
   * Receives final STT updates from the capture pipeline.
   */
  public handleSttFinal(
    text: string,
    options?: Parameters<typeof this.coordinator.handleSttFinal>[1]
  ): void {
    this.coordinator.handleSttFinal(text, options);
  }

  /**
   * Records STT errors without stopping the listening session.
   */
  public handleSttError(error: unknown): void {
    this.coordinator.handleSttError(error);
  }

  /**
   * Receives STT window buffer progress from preload level events.
   */
  public handleSttWindowBufferedSec(value: number): void {
    this.coordinator.handleSttWindowBufferedSec(value);
  }

  private startStreamingSession(): void {
    this.coordinator.startStreamingSession();
  }

  private async stopStreamingSession(): Promise<void> {
    await this.coordinator.stopStreamingSession();
  }

  /**
   * Resets the billing tracker for the current session.
   * Called by React layer when a new session is created/switched.
   */
  public resetBillingTracker(): void {
    const sessionId = getCurrentSessionId();
    if (!sessionId) return;
    resetBillingSummary(sessionId);
  }

  /**
   * Returns the current billing summary for the active session.
   */
  public getBillingSummary(): SttBillingSummary | null {
    const sessionId = getCurrentSessionId();
    if (!sessionId) return null;
    return loadBillingSummary(sessionId);
  }

  /**
   * Sets the ensureSession callback for live interview mode.
   * Called by React layer after replay service is initialized.
   */
  public setEnsureSession(callback: () => Promise<string | null>): void {
    this.coordinator.setEnsureSession(callback);
  }

  public getSttCoordinator(): InterviewSttCoordinator {
    return this.coordinator.getSttCoordinator();
  }

  /**
   * Returns the STT session controller for replay overlay billing checks.
   */
  public getSttController(): SttSessionController {
    return this.coordinator.getSttController();
  }
}
