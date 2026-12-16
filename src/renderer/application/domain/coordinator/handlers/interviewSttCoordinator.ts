import type { Logger } from 'lib/logger/Logger';
import type { SttServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import type { AppError } from 'shared/appError';
import {
  STT_LIVE_CAPABILITY_REQUIREMENT,
  type SttCapabilityRequirement,
  type SttCapabilityRoute,
} from 'shared/stt/capabilityRoute';
// interviewSttCoordinator manages STT flows and transcript updates.
import type {
  SttEventContext,
  SttListenConfig,
  SttProviderId,
  SttSessionMode,
  SttTranscriptBoundary,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import type {
  LocalAudioCaptureFlowConfig,
  LocalAudioCapturePort,
} from '../../../flows/stt/sttEventHandlers';
import {
  finalizeLocalAudioSegmentForSend,
  finalizeReplayAudioSegmentsForSend,
  handleClearSttTranscript,
  handleReset,
  handleResetStt,
  handleSttCommitWindow,
  handleSttDebugRefineWindow,
  handleSttError,
  handleSttPreviewWindow,
  handleSttStart,
  handleSttStop,
  resolveSttRouteForStart,
} from '../../../flows/stt/sttFlow';
import { emitSttFlowNotification } from '../../../flows/stt/sttFlowNotifications';
import { formatQuestion } from '../../../mapping/questionFormat';
import type { InterviewProductStatus } from '../../../types/InterviewApplicationTypes';
import type { NotificationCenter } from '../../notification/core/NotificationCenter';
import type {
  CapturedAudioSegmentInput,
  LocalAudioSegmentInput,
} from '../../replay/audioBindings';
import type { InterviewStrategyManager } from '../../strategy/interviewStrategyManager';
import type { InterviewPendingQuestionManager } from './interviewPendingQuestion';
import type { StreamingSessionManager } from './interviewStreamingSession';

/**
 * Notification dependencies for STT coordination.
 */
export type SttNotificationDeps = {
  notificationCenter?: NotificationCenter;
  logger: Logger;
  notify: () => void;
};

/**
 * Coordinator dependencies grouped by responsibility (Interface Segregation).
 */
export type SttCoordinatorDeps = {
  sttFacade: SttServiceFacade;
  /** 中文：设置层在每次新 STT 会话启动前提供完整路由快照。 */
  getSttRoute: (
    /** 中文：业务可选的 STT Service 执行形态要求。 */
    requirement?: SttCapabilityRequirement
  ) => SttCapabilityRoute | null;
  localAudioCapture?: LocalAudioCapturePort;
  getLocalAudioCaptureConfig?: () => LocalAudioCaptureFlowConfig;
  onLocalAudioSegmentFinalized?: (
    segment: LocalAudioSegmentInput
  ) => Promise<void> | void;
  /** STT Stop 时接收 remote 尾段，不在协调器内猜测卡片归属。 */
  onRemoteAudioSegmentFinalized?: (
    /** remote STT 同源捕获并已封存的尾段。 */
    segment: CapturedAudioSegmentInput
  ) => Promise<void> | void;
  sttController: {
    startListening: () => boolean;
    stopListening: () => void;
    getState: () => { status: string; finalText?: string | null };
    setPartialText: (text: string, options?: { replace?: boolean }) => boolean;
    setFinalText: (text: string) => boolean;
    setFormattedFinalText: (text: string | null) => boolean;
    toggleQuestionDisplayMode: () => boolean;
    reset: () => void;
    clearTranscript: () => void;
    setWindowDurationSec?: (value: number) => boolean;
    setWindowBufferedSec?: (value: number) => boolean;
    setCommitInFlight?: (value: boolean) => boolean;
    setCommitFailed?: (value: boolean) => boolean;
  };
  strategyManager: InterviewStrategyManager;
  streamingSession: StreamingSessionManager;
  pendingQuestionManager: InterviewPendingQuestionManager;
  notification: SttNotificationDeps;
  setProductStatusOverride: (status?: InterviewProductStatus) => void;
  setLastAutoTriggeredFinalText: (value: string | null) => void;
};

/** 中文：活动 STT 会话冻结的 Provider 与模式；设置变更只影响下一次会话。 */
type ActiveSttSession = Readonly<{
  /** 中文：本进程内单调递增的会话代号，用于隔离停止重开的录音证据。 */
  identity: string;
  /** 中文：本次活动会话启动时冻结的完整 STT 路由。 */
  route: SttCapabilityRoute;
  /** 中文：本次活动会话启动时实际选择的 Provider。 */
  providerId: SttProviderId;
  /** 中文：本次活动会话固定使用的长占用或句窗模式。 */
  sessionMode: SttSessionMode;
}>;

type SttTranscriptEventOptions = {
  /** 中文：是否用当前事件替换临时识别文本。 */
  replace?: boolean;
  /** 中文：事件所属的稳定分段身份，用于发送边界隔离迟到结果。 */
  segmentIdentity?: SttTranscriptSegmentIdentity;
};

type BufferedSttTranscriptEvent =
  | {
      /** 中文：发送边界期间暂存的临时识别事件。 */
      kind: 'partial';
      /** 中文：Provider 产生的临时文本。 */
      text: string;
      /** 中文：临时文本所属的通用分段身份。 */
      options?: SttTranscriptEventOptions;
    }
  | {
      /** 中文：发送边界期间暂存的最终识别事件。 */
      kind: 'final';
      /** 中文：Provider 产生的最终文本。 */
      text: string;
      /** 中文：最终文本所属的通用分段身份。 */
      options?: Pick<SttTranscriptEventOptions, 'segmentIdentity'>;
    };

/**
 * Coordinates STT flow behavior and transcript updates.
 */
export class InterviewSttCoordinator {
  private readonly sttFacade: SttServiceFacade;
  /** 中文：只在新会话启动边界读取设置层路由，执行期不再访问设置。 */
  private readonly getSttRoute: (
    /** 中文：业务可选的 STT Service 执行形态要求。 */
    requirement?: SttCapabilityRequirement
  ) => SttCapabilityRoute | null;
  private readonly localAudioCapture?: LocalAudioCapturePort;
  private readonly getLocalAudioCaptureConfig?: () => LocalAudioCaptureFlowConfig;
  private readonly onLocalAudioSegmentFinalized?: (
    segment: LocalAudioSegmentInput
  ) => Promise<void> | void;
  private readonly onRemoteAudioSegmentFinalized?: (
    /** remote STT 同源捕获并已封存的尾段。 */
    segment: CapturedAudioSegmentInput
  ) => Promise<void> | void;
  private readonly sttController: SttCoordinatorDeps['sttController'];
  private readonly strategyManager: InterviewStrategyManager;
  private readonly streamingSession: StreamingSessionManager;
  private readonly pendingQuestionManager: InterviewPendingQuestionManager;
  private readonly notification: SttNotificationDeps;
  private readonly setProductStatusOverride: (
    status?: InterviewProductStatus
  ) => void;
  private readonly setLastAutoTriggeredFinalText: (
    value: string | null
  ) => void;
  /** 中文：活动 STT 会话快照；为空表示当前没有需要隔离的活动会话。 */
  private activeSttSession: ActiveSttSession | null = null;
  /** 中文：活动 STT 会话代号，只增不减，区分相同路由的多次启动。 */
  private sttSessionIdentitySequence = 0;
  /** 中文：最近一次已启动会话的路由，仅用于停止后的清理和诊断，不参与下一次选择。 */
  private lastSttSession: ActiveSttSession | null = null;
  /** 中文：当前原生 STT 会话的身份；不同会话的分段不能混用。 */
  private sttSegmentSessionId: string | null = null;
  /** 中文：发送边界前已经观察到的分段键；边界建立时整体退休。 */
  private readonly observedSttSegmentKeys = new Set<string>();
  /** 中文：已经跨过发送边界的分段键；迟到 partial/final 均不得再交付。 */
  private readonly retiredSttSegmentKeys = new Set<string>();
  /** 中文：原生层在发送边界时已创建、但 Renderer 还未观察到的最高分段。 */
  private retiredSttSegmentBoundary: SttTranscriptBoundary | null = null;
  /** 中文：发送边界异步完成期间暂存事件，防止新分段被清理动作误删。 */
  private pendingSttTranscriptBoundary: {
    bufferedEvents: BufferedSttTranscriptEvent[];
  } | null = null;

  private _lastCommitBufferedSec = 0;

  public setLastCommitBufferedSec(value: number): void {
    this._lastCommitBufferedSec = value;
  }

  constructor(deps: SttCoordinatorDeps) {
    this.sttFacade = deps.sttFacade;
    this.getSttRoute = deps.getSttRoute;
    this.localAudioCapture = deps.localAudioCapture;
    this.getLocalAudioCaptureConfig = deps.getLocalAudioCaptureConfig;
    this.onLocalAudioSegmentFinalized = deps.onLocalAudioSegmentFinalized;
    this.onRemoteAudioSegmentFinalized = deps.onRemoteAudioSegmentFinalized;
    this.sttController = deps.sttController;
    this.strategyManager = deps.strategyManager;
    this.streamingSession = deps.streamingSession;
    this.pendingQuestionManager = deps.pendingQuestionManager;
    this.notification = deps.notification;
    this.setProductStatusOverride = deps.setProductStatusOverride;
    this.setLastAutoTriggeredFinalText = deps.setLastAutoTriggeredFinalText;
    this.sttFacade.onAudioEvidenceError?.((error, context) => {
      this.handleAudioEvidenceError(error, context);
    });
    this.localAudioCapture?.onAudioEvidenceError?.(error => {
      if (this.activeSttSession) {
        this.handleAudioEvidenceError(error);
      }
    });
  }

  private handleAudioEvidenceError(
    /** 中文：已经归一化的公共音频证据错误。 */
    error: AppError,
    /** 中文：remote STT 错误携带的活动会话身份。 */
    context?: SttEventContext
  ): void {
    // 中文：证据失败只提示保存风险，不停止 STT，也不改变计费终态。
    this.notification.logger.warn('stt.audio_evidence.failed', {
      code: error.code,
      reason: error.reason ?? null,
      message: error.message ?? null,
      sessionId: context?.sessionId ?? null,
    });
    emitSttFlowNotification(
      this.notification.notificationCenter,
      error,
      this.notification.logger
    );
    this.setProductStatusOverride('retryable_error');
    this.notification.notify();
  }

  private beginActiveSttSession(route: SttCapabilityRoute): void {
    if (this.activeSttSession) {
      return;
    }
    this.resetSttSegmentBoundaryState();
    const providerId = route.providerId;
    const session = Object.freeze({
      identity: `stt-${++this.sttSessionIdentitySequence}`,
      route,
      providerId,
      /** 中文：本次会话模式由选择层冻结在 Route 中，不能由 Provider 默认值覆盖。 */
      sessionMode: route.mode,
    });
    this.activeSttSession = session;
    this.lastSttSession = session;
  }

  private endActiveSttSessionIfIdle(): void {
    if (this.sttController.getState().status !== 'listening') {
      this.activeSttSession = null;
    }
  }

  private getActiveSttProviderId(): string {
    return (
      this.activeSttSession?.providerId ??
      this.lastSttSession?.providerId ??
      'unknown'
    );
  }

  private getActiveSttSessionMode(): SttSessionMode {
    return (
      this.activeSttSession?.sessionMode ??
      this.lastSttSession?.sessionMode ??
      'continuous_stream'
    );
  }

  /** 中文：供同一面试请求读取活动 STT 会话模式，不读取可变设置策略。 */
  public getCurrentSttSessionMode(): SttSessionMode {
    return this.getActiveSttSessionMode();
  }

  /** 中文：返回当前活动会话身份；停止重开后必定变化。 */
  public getCurrentSttSessionIdentity(): string | null {
    return this.activeSttSession?.identity ?? null;
  }

  /** 中文：返回活动 STT 会话冻结的路由，供运行时模式切换继续复用同一快照。 */
  public getCurrentSttRoute(): SttCapabilityRoute | null {
    return this.activeSttSession?.route ?? null;
  }

  private resetSttSegmentBoundaryState(): void {
    this.sttSegmentSessionId = null;
    this.observedSttSegmentKeys.clear();
    this.retiredSttSegmentKeys.clear();
    this.retiredSttSegmentBoundary = null;
    this.pendingSttTranscriptBoundary = null;
  }

  private getSttSegmentKey(
    /** 中文：统一 STT 事件的稳定分段身份。 */
    segmentIdentity: SttTranscriptSegmentIdentity
  ): string {
    return `${segmentIdentity.sessionId}\u0000${segmentIdentity.segmentId}`;
  }

  private acceptSttSegmentEvent(
    /** 中文：当前事件携带的分段身份；没有身份时沿用原有非分段路径。 */
    segmentIdentity?: SttTranscriptSegmentIdentity
  ): boolean {
    if (!segmentIdentity) {
      return true;
    }
    if (this.sttSegmentSessionId === null) {
      this.sttSegmentSessionId = segmentIdentity.sessionId;
    }
    if (segmentIdentity.sessionId !== this.sttSegmentSessionId) {
      return false;
    }
    const key = this.getSttSegmentKey(segmentIdentity);
    if (this.retiredSttSegmentKeys.has(key)) {
      return false;
    }
    if (
      this.retiredSttSegmentBoundary &&
      segmentIdentity.sessionId === this.retiredSttSegmentBoundary.sessionId &&
      segmentIdentity.segmentId <= this.retiredSttSegmentBoundary.segmentId
    ) {
      return false;
    }
    this.observedSttSegmentKeys.add(key);
    return true;
  }

  private retireObservedSttSegments(): void {
    for (const key of this.observedSttSegmentKeys) {
      this.retiredSttSegmentKeys.add(key);
    }
    this.observedSttSegmentKeys.clear();
  }

  private applySttTranscriptBoundary(
    /** 中文：发送时从原生层取得的已退休分段水位。 */
    boundary: SttTranscriptBoundary | null
  ): void {
    if (!boundary) {
      return;
    }
    if (this.sttSegmentSessionId === null) {
      this.sttSegmentSessionId = boundary.sessionId;
    }
    if (this.sttSegmentSessionId !== boundary.sessionId) {
      return;
    }
    if (!Number.isSafeInteger(boundary.segmentId) || boundary.segmentId < 0) {
      return;
    }
    if (
      !this.retiredSttSegmentBoundary ||
      boundary.segmentId > this.retiredSttSegmentBoundary.segmentId
    ) {
      this.retiredSttSegmentBoundary = Object.freeze({ ...boundary });
    }
  }

  private replayBufferedSttTranscriptEvents(
    /** 中文：已完成原生分段轮换的发送边界上下文。 */
    boundaryState: {
      bufferedEvents: BufferedSttTranscriptEvent[];
    },
    /** 中文：原生层在发送时已退休的分段；null 表示该 Provider 没有轮换能力。 */
    boundary: SttTranscriptBoundary | null
  ): void {
    if (this.pendingSttTranscriptBoundary !== boundaryState) {
      return;
    }
    this.pendingSttTranscriptBoundary = null;
    this.applySttTranscriptBoundary(boundary);
    for (const event of boundaryState.bufferedEvents) {
      if (event.kind === 'partial') {
        this.applySttPartial(event.text, event.options);
      } else {
        this.applySttFinal(event.text, event.options);
      }
    }
  }

  private async rotateSttTranscriptSegmentAtSend(): Promise<void> {
    const rotate = this.sttFacade.rotateTranscriptSegmentAtSend;
    if (!rotate) {
      return;
    }
    const boundaryState = {
      bufferedEvents: [] as BufferedSttTranscriptEvent[],
    };
    this.pendingSttTranscriptBoundary = boundaryState;
    let rotatePromise: Promise<SttTranscriptBoundary | null>;
    try {
      rotatePromise = rotate();
    } catch (error) {
      this.pendingSttTranscriptBoundary = null;
      this.notification.logger.warn(
        'stt.transcript_segment.rotate_at_send.failed',
        {
          error,
        }
      );
      this.setProductStatusOverride('retryable_error');
      this.notification.notify();
      return;
    }
    try {
      const boundary = await rotatePromise;
      this.replayBufferedSttTranscriptEvents(boundaryState, boundary);
    } catch (error) {
      if (this.pendingSttTranscriptBoundary !== boundaryState) {
        return;
      }
      this.pendingSttTranscriptBoundary = null;
      // 中文：轮换失败时不能把无法归属的事件继续写入下一题，丢弃并显式提示。
      boundaryState.bufferedEvents.length = 0;
      this.notification.logger.warn(
        'stt.transcript_segment.rotate_at_send.failed',
        {
          error,
        }
      );
      this.setProductStatusOverride('retryable_error');
      this.notification.notify();
    }
  }

  private bufferSttTranscriptEvent(event: BufferedSttTranscriptEvent): boolean {
    if (!this.pendingSttTranscriptBoundary) {
      return false;
    }
    this.pendingSttTranscriptBoundary.bufferedEvents.push(event);
    return true;
  }

  private applySttPartial(
    text: string,
    options?: SttTranscriptEventOptions
  ): void {
    if (!this.acceptSttSegmentEvent(options?.segmentIdentity)) {
      return;
    }
    if (!this.sttController.setPartialText(text, options)) {
      return;
    }
    this.notification.notify();
  }

  private applySttFinal(
    text: string,
    options?: Pick<SttTranscriptEventOptions, 'segmentIdentity'>
  ): void {
    const segmentIdentity = options?.segmentIdentity;
    if (!this.acceptSttSegmentEvent(segmentIdentity)) {
      return;
    }
    const sessionMode = this.getActiveSttSessionMode();
    if (sessionMode === 'sentence_window_commit') {
      const normalized = text.trim();
      if (!normalized) {
        return;
      }
      // Billing moved to entry points (handleSttCommitWindow, replayOverlayActions,
      // interviewCoordinator.handleAiRequest) where bufferedSec is correctly captured.
      this.pendingQuestionManager.appendFromStt(normalized, segmentIdentity);
      this.notification.notify();
      return;
    }
    if (!this.sttController.setFinalText(text)) {
      return;
    }
    const finalText = this.sttController.getState().finalText ?? '';
    const formatted = formatQuestion(
      finalText,
      this.strategyManager.getQuestionFormatStrategy()
    );
    this.sttController.setFormattedFinalText(formatted);
    this.pendingQuestionManager.appendFromStt(finalText, segmentIdentity);
    this.notification.notify();
  }

  /**
   * 中文：建立问题发送边界，清理本题展示并退休边界前已见的 STT 分段。
   * 不停止原生会话，因此边界后的新分段仍可继续进入下一题。
   */
  public async preparePendingQuestionForSend(
    /** 中文：发送瞬间捕获的 Pending 时间戳；不匹配时忽略过期发送动作。 */
    expectedTimestamp?: number
  ): Promise<void> {
    if (expectedTimestamp !== undefined) {
      const pendingQuestion = this.pendingQuestionManager.getPendingQuestion();
      if (!pendingQuestion || pendingQuestion.timestamp !== expectedTimestamp) {
        return;
      }
    }
    this.retireObservedSttSegments();
    this.sttController.clearTranscript();
    const dismissed =
      this.pendingQuestionManager.dismissPendingQuestion(expectedTimestamp);
    if (!dismissed) {
      this.notification.notify();
    }
    await this.rotateSttTranscriptSegmentAtSend();
  }

  public handleSttPartial(
    text: string,
    options?: SttTranscriptEventOptions
  ): void {
    if (this.bufferSttTranscriptEvent({ kind: 'partial', text, options })) {
      return;
    }
    this.applySttPartial(text, options);
  }

  public handleSttFinal(
    text: string,
    options?: Pick<SttTranscriptEventOptions, 'segmentIdentity'>
  ): void {
    if (this.bufferSttTranscriptEvent({ kind: 'final', text, options })) {
      return;
    }
    this.applySttFinal(text, options);
  }

  public async handleSttError(error: unknown): Promise<void> {
    try {
      await handleSttError(this.getSttFlowDeps(), error);
    } finally {
      this.endActiveSttSessionIfIdle();
    }
  }

  public async handleSttStart(): Promise<void> {
    const routeResolution = resolveSttRouteForStart(
      {
        /** 中文：协调器只提供设置路由快照，不在执行层重新选 Provider。 */
        getSttRoute: this.getSttRoute,
        /** 中文：路由配置错误沿用协调器的产品状态出口。 */
        setProductStatusOverride: this.setProductStatusOverride,
        /** 中文：路由配置错误沿用协调器的状态刷新出口。 */
        notify: this.notification.notify,
        /** 中文：路由错误消息通过公共 NotificationCenter 统一映射。 */
        notificationCenter: this.notification.notificationCenter,
        /** 中文：路由错误日志使用协调器共享 Logger。 */
        logger: this.notification.logger,
      },
      STT_LIVE_CAPABILITY_REQUIREMENT
    );
    const route = routeResolution.route;
    if (!route) {
      if (!routeResolution.errorHandled) {
        this.setProductStatusOverride('provider_not_configured');
        this.notification.notify();
      }
      return;
    }
    this.beginActiveSttSession(route);
    if (this.getActiveSttSessionMode() === 'sentence_window_commit') {
      this.sttController.setWindowDurationSec?.(
        this.strategyManager.getSttAutoCommitConfig().sentenceWindowSec ?? 60
      );
    }
    try {
      await handleSttStart(this.getSttFlowDeps());
    } finally {
      this.endActiveSttSessionIfIdle();
    }
  }

  public async handleSttStop(): Promise<void> {
    try {
      await handleSttStop(this.getSttFlowDeps());
    } finally {
      this.endActiveSttSessionIfIdle();
    }
  }

  public async handleSttCommitWindow(): Promise<void> {
    await handleSttCommitWindow(this.getSttFlowDeps());
  }

  public async commitWindowNow(): Promise<string | undefined> {
    return this.sttFacade.commitWindowNow?.();
  }

  /** 中文：当前识别会话能否使用公共轮次收尾。 */
  public canFinalizeCurrentTurn(): boolean {
    return this.sttFacade.canFinalizeCurrentTurn?.() === true;
  }

  /** 中文：在公共收尾期间隔离文本事件，用水位区分已提交轮次与后续语音。 */
  public async finalizeCurrentTurn(): Promise<string> {
    if (!this.sttFacade.finalizeCurrentTurn) {
      throw {
        code: 'provider_not_configured',
        reason: 'stt_turn_finalization_unsupported',
      };
    }
    if (this.pendingSttTranscriptBoundary) {
      throw { code: 'conflict', reason: 'stt_audio_boundary_in_progress' };
    }
    const activeSession = this.activeSttSession;
    if (
      !activeSession ||
      this.sttController.getState().status !== 'listening'
    ) {
      throw { code: 'conflict', reason: 'stt_not_running' };
    }
    const snapshot = this.pendingQuestionManager.getPendingQuestion();
    const boundaryState = {
      bufferedEvents: [] as BufferedSttTranscriptEvent[],
    };
    this.pendingSttTranscriptBoundary = boundaryState;
    try {
      const result = await this.sttFacade.finalizeCurrentTurn();
      if (
        this.activeSttSession !== activeSession ||
        this.sttController.getState().status !== 'listening'
      ) {
        throw { code: 'conflict', reason: 'stt_session_changed' };
      }
      if (
        !result.boundary.sessionId ||
        !Number.isSafeInteger(result.boundary.segmentId) ||
        result.boundary.segmentId < 0 ||
        (this.sttSegmentSessionId &&
          this.sttSegmentSessionId !== result.boundary.sessionId)
      ) {
        throw { code: 'retryable', reason: 'stt_invalid_turn_boundary' };
      }
      if (snapshot)
        this.pendingQuestionManager.dismissPendingQuestion(snapshot.timestamp);
      this.sttController.clearTranscript();
      this.replayBufferedSttTranscriptEvents(boundaryState, result.boundary);
      this.notification.notify();
      return result.text;
    } catch (error) {
      // 中文：收尾未成功时不能丢弃等待期间收到的文本事件。
      this.replayBufferedSttTranscriptEvents(boundaryState, null);
      throw error;
    }
  }

  /** 在发送边界封存 local 录音并立即为下一轮继续捕获。 */
  public async finalizeLocalAudioSegment(): Promise<LocalAudioSegmentInput | null> {
    return finalizeLocalAudioSegmentForSend(this.getSttFlowDeps());
  }

  /** 在同一发送边界封存双方音频，但保持实时 STT 运行。 */
  public async finalizeReplayAudioSegments(): Promise<{
    /** 当前 local 捕获封存的片段。 */
    local: LocalAudioSegmentInput | null;
    /** 当前 remote 捕获旋转出的片段。 */
    remote: CapturedAudioSegmentInput | null;
  }> {
    return finalizeReplayAudioSegmentsForSend(this.getSttFlowDeps());
  }

  public async handleSttDebugRefineWindow(): Promise<void> {
    await handleSttDebugRefineWindow(this.getSttFlowDeps());
  }

  public async handleSttPreviewWindow(input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }): Promise<void> {
    await handleSttPreviewWindow(this.getSttFlowDeps(), input);
  }

  public async handleReset(): Promise<void> {
    try {
      await handleReset(this.getSttFlowDeps());
    } finally {
      this.endActiveSttSessionIfIdle();
    }
  }

  public async handleResetStt(): Promise<void> {
    try {
      await handleResetStt(this.getSttFlowDeps());
    } finally {
      this.endActiveSttSessionIfIdle();
    }
  }

  public async handleClearTranscript(): Promise<void> {
    await handleClearSttTranscript(this.getSttFlowDeps());
  }

  public handleSttWindowBufferedSec(value: number): void {
    if (!this.sttController.setWindowBufferedSec?.(value)) {
      return;
    }
    this.notification.notify();
  }

  public handleToggleQuestionFormat(): void {
    if (!this.sttController.toggleQuestionDisplayMode()) {
      return;
    }
    this.notification.notify();
  }

  public async updateSttConfig(config: SttListenConfig): Promise<void> {
    if (this.sttController.getState().status !== 'listening') {
      return;
    }
    await this.sttFacade.updateConfig(config);
  }

  private getSttFlowDeps() {
    return {
      sttFacade: this.sttFacade,
      getSttRoute: () => this.activeSttSession?.route ?? null,
      localAudioCapture: this.localAudioCapture,
      getLocalAudioCaptureConfig: this.getLocalAudioCaptureConfig,
      onLocalAudioSegmentFinalized: this.onLocalAudioSegmentFinalized,
      onRemoteAudioSegmentFinalized: this.onRemoteAudioSegmentFinalized,
      sttStreamingMode: this.strategyManager.getSttStreamingMode(),
      getSttAutoCommitConfig: () =>
        this.strategyManager.getSttAutoCommitConfig(),
      sttController: this.sttController,
      startStreamingSession: (route: SttCapabilityRoute) =>
        this.streamingSession.start(route),
      stopStreamingSession: () => this.streamingSession.stop(),
      cancelStreamingSession: () => this.streamingSession.cancel(),
      notify: () => this.notification.notify(),
      logger: this.notification.logger,
      notificationCenter: this.notification.notificationCenter,
      getSttProviderId: () => this.getActiveSttProviderId(),
      getSttSessionMode: () => this.getActiveSttSessionMode(),
      setProductStatusOverride: this.setProductStatusOverride,
      setLastAutoTriggeredFinalText: this.setLastAutoTriggeredFinalText,
      onCommitCaptured: (bufferedSec: number) => {
        this._lastCommitBufferedSec = bufferedSec;
      },
    };
  }
}
