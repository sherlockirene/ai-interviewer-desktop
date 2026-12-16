import type { Logger } from 'lib/logger/Logger';
import type { ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { SttEventSubscriptionFacade } from 'renderer/facade/domain/InterviewFacade';
import type {
  SttCapabilityRequirement,
  SttCapabilityRoute,
} from 'shared/stt/capabilityRoute';
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';
import type { InterviewCardRepository } from '../cards/InterviewCardRepository';
import type { InterviewCardSource } from '../cards/InterviewCardSource';
import type { SessionInterviewCardSource } from '../cards/SessionInterviewCardSource';
import type { NotificationCenter } from '../domain/notification/core/NotificationCenter';
import type {
  CapturedAudioSegmentInput,
  LocalAudioSegmentInput,
} from '../domain/replay/audioBindings';
import type { InterviewReplayRecorder } from '../domain/replay/core/write/InterviewReplayRecorder';
import type { SttStreamingMode } from '../flows/shared/streamingFlow';
import type {
  LocalAudioCaptureFlowConfig,
  LocalAudioCapturePort,
} from '../flows/stt/sttEventHandlers';
// interviewState defines defaults and service option types.
import type { QuestionFormatStrategy } from '../mapping/questionFormat';
import type {
  InterviewProductStatus,
  InterviewViewState,
} from '../types/InterviewApplicationTypes';

export type ViewStateListener = (viewState: InterviewViewState) => void;
export type AiTriggerStrategy = 'manual_only' | 'auto_on_final';
export type SttAutoCommitConfig = {
  silenceMs: number;
  minChars: number;
  sentenceWindowSec?: number;
  sentenceTrimLeadingSilence?: boolean;
  sentenceMinSpeechMs?: number;
  vadEngine?: 'energy' | 'silero';
  vadCompactEnabled?: boolean;
  sttTuningConfig?: Partial<SttTuningConfig>;
};

export const DEFAULT_STT_AUTO_COMMIT: SttAutoCommitConfig = {
  silenceMs: 900,
  minChars: 6,
  sentenceWindowSec: 60,
  sentenceTrimLeadingSilence: true,
  sentenceMinSpeechMs: 300,
  vadEngine: 'energy',
  vadCompactEnabled: true,
};

export const DEFAULT_QUESTION_FORMAT_STRATEGY: QuestionFormatStrategy = 'basic';
/**
 * Memory assembly configuration snapshot for AI requests.
 */
export type MemoryConfig = {
  shortTermEnabled: boolean;
  longTermEnabled: boolean;
  shortTermN: number;
  longTermTopK: number;
  knowledgeBaseIds?: string[];
};

export const DEFAULT_AI_REQUEST_TIMEOUT_MS = 60_000;
export const DEFAULT_MEMORY_CONFIG: MemoryConfig = {
  shortTermEnabled: false,
  longTermEnabled: false,
  shortTermN: 3,
  longTermTopK: 3,
  knowledgeBaseIds: [],
};

export type InterviewApplicationServiceOptions = {
  /** 中文：设置层在每次 STT 会话启动前提供的完整能力路由。 */
  getSttRoute?: (
    /** 中文：业务可选的 STT Service 执行形态要求。 */
    requirement?: SttCapabilityRequirement
  ) => SttCapabilityRoute | null;
  /** 中文：统一 STT 事件桥的 Renderer 订阅入口，不执行 Provider 请求。 */
  sttEventSubscriptionFacade?: SttEventSubscriptionFacade;
  localAudioCapture?: LocalAudioCapturePort;
  getLocalAudioCaptureConfig?: () => LocalAudioCaptureFlowConfig;
  onLocalAudioSegmentFinalized?: (
    segment: LocalAudioSegmentInput
  ) => Promise<void> | void;
  /** STT Stop 时保存 remote 尾段，禁止按停止瞬间的 active card 猜测归属。 */
  onRemoteAudioSegmentFinalized?: (
    /** remote STT 同源捕获并已封存的尾段。 */
    segment: CapturedAudioSegmentInput
  ) => Promise<void> | void;
  sttStreamingMode?: SttStreamingMode;
  aiTriggerStrategy?: AiTriggerStrategy;
  sttAutoCommitConfig?: SttAutoCommitConfig;
  questionFormatStrategy?: QuestionFormatStrategy;
  aiRequestTimeoutMs?: number;
  memoryConfig?: MemoryConfig;
  memoryProvider?: MemoryProvider;
  contextAssembler?: ContextAssembler;
  interviewCardRepository?: InterviewCardRepository;
  historyCardSource?: InterviewCardSource;
  sessionCardSource?: SessionInterviewCardSource;
  replayRecorder?: InterviewReplayRecorder;
  notificationCenter?: NotificationCenter;
  getInterviewContext?: () => { enabled: boolean; promptContext?: string };
  ensureSession?: () => Promise<string | null>;
  logger?: Logger;
};

export type ProductStatusSetter = (status?: InterviewProductStatus) => void;
