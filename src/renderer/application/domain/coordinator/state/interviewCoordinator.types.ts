// Shared dependency types for InterviewCoordinator construction and wiring.
import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { AiAnswerState } from 'renderer/domain/ai/contracts';
import type {
  AiServiceFacade,
  SttEventSubscriptionFacade,
  SttServiceFacade,
} from 'renderer/facade/domain/InterviewFacade';
import type {
  SttCapabilityRequirement,
  SttCapabilityRoute,
} from 'shared/stt/capabilityRoute';
import type { InterviewCardRepository } from '../../../cards/InterviewCardRepository';
import type { SessionInterviewCardSource } from '../../../cards/SessionInterviewCardSource';
import type { AiSessionController } from '../../../controllers/AiSessionController';
import type { SttSessionController } from '../../../controllers/SttSessionController';
import type {
  LocalAudioCaptureFlowConfig,
  LocalAudioCapturePort,
} from '../../../flows/stt/sttEventHandlers';
import type { NotificationCenter } from '../../notification/core/NotificationCenter';
import type {
  CapturedAudioSegmentInput,
  LocalAudioSegmentInput,
} from '../../replay/audioBindings';
import type { InterviewReplayRecorder } from '../../replay/core/write/InterviewReplayRecorder';
import type { InterviewStrategyManager } from '../../strategy/interviewStrategyManager';
import type { createInterviewSubscriptionManager } from '../../subscription/interviewSubscriptionManager';

export type SubscriptionManager = ReturnType<
  typeof createInterviewSubscriptionManager
>;

/**
 * Coordinator state interface using AiAnswerState instead of legacy AiState
 */
export interface CoordinatorState {
  aiState: AiAnswerState;
  // Additional state fields can be added here as needed
}

export type CoordinatorDeps = {
  sttFacade: SttServiceFacade;
  /** 中文：设置层在 STT 启动边界提供的路由快照；协调器不读取设置 Store。 */
  getSttRoute: (
    /** 中文：业务可选的 STT Service 执行形态要求。 */
    requirement?: SttCapabilityRequirement
  ) => SttCapabilityRoute | null;
  aiFacade: AiServiceFacade;
  sttController: SttSessionController;
  aiController: AiSessionController;
  logger: Logger;
  /** 中文：统一 STT 事件桥的 Renderer 订阅入口，不执行 Provider 请求。 */
  sttEventSubscriptionFacade?: SttEventSubscriptionFacade;
  localAudioCapture?: LocalAudioCapturePort;
  getLocalAudioCaptureConfig?: () => LocalAudioCaptureFlowConfig;
  onLocalAudioSegmentFinalized?: (
    segment: LocalAudioSegmentInput
  ) => Promise<void> | void;
  /** STT Stop 时接收 remote 尾段并交给未绑定音频恢复流程。 */
  onRemoteAudioSegmentFinalized?: (
    /** remote STT 同源捕获并已封存的尾段。 */
    segment: CapturedAudioSegmentInput
  ) => Promise<void> | void;
  subscription: SubscriptionManager;
  strategyManager: InterviewStrategyManager;
  memoryProvider: MemoryProvider;
  contextAssembler: ContextAssembler;
  interviewCardRepository: InterviewCardRepository;
  sessionCardSource: SessionInterviewCardSource;
  replayRecorder?: InterviewReplayRecorder;
  notificationCenter?: NotificationCenter;
  getInterviewContext?: () => { enabled: boolean; promptContext?: string };
  ensureSession?: () => Promise<string | null>;
};
