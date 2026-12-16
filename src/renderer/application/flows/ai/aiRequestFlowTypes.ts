import type { AiStreamPresentationPolicy } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type { AiRequestCancelReason } from 'lib/ai/types';
// aiRequestFlowTypes contains shared dependency and metadata types for AI flow modules.
import type { Logger } from 'lib/logger/Logger';
import type {
  ContextAssembler,
  ShortTermEntry,
} from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { AiTokenTelemetryUpdate } from 'preload/ai/request/aiTokenTelemetryStore';
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import type { InterviewCardRepository } from '../../cards/InterviewCardRepository';
import type { InterviewCardSnapshot } from '../../cards/InterviewCardSnapshot';
import type { MemoryConfig } from '../../state/interviewState';
import type { AiTaskPresentationRegistry } from './aiTaskPresentationStore';
import type { AiTaskUserFacingStateRegistry } from './aiTaskUserFacingState';

/** 中文：所有 AI 任务共享的请求身份、日志和基础超时依赖。 */
export type AiTaskRequestContextDeps = {
  /** 当前 AI 流程日志器。 */
  logger: Logger;
  /** 读取统一 AI 请求总超时。 */
  getAiRequestTimeoutMs: () => number;
  /** 当前请求序号。 */
  requestId: number;
  /** 当前面试卡片标识。 */
  cardId?: string;
  /** 当前请求分组标识。 */
  groupId?: string;
  /** 中文：当前请求所属的面试会话，用于页面快照作用域隔离。 */
  sessionId?: string;
  /** 中文：当前页面快照的任务目标，例如 resume、job、card 或 session。 */
  presentationTarget?: string;
  /** 中文：公共页面快照注册表；业务层不直接管理页面订阅。 */
  presentationRegistry?: AiTaskPresentationRegistry;
  /** 中文：全局状态栏消费的任务活动与唯一终态注册表。 */
  userFacingStateRegistry?: AiTaskUserFacingStateRegistry;
};

export type { AiTaskExecutionMode } from 'lib/ai/types';

/** 中文：只供公共 transport 生命周期使用的依赖，不包含任务上下文组装器。 */
export type AiTaskExecutionDeps = AiTaskRequestContextDeps & {
  /** 中文：预算舍弃历史或资料时提示用户，不携带正文。 */
  onContextBudgetTrimmed?: (report: {
    /** 中文：舍弃的短期问答轮数。 */ removedShortTermTurns: number;
    /** 中文：舍弃的长期资料条目数。 */ removedLongTermBlocks: number;
  }) => void;
  /** 统一 AI transport facade。 */
  aiFacade: AiServiceFacade;
  /** 可选的统一 AI 请求首 token 超时；未配置时沿用总超时。 */
  getAiRequestFirstTokenTimeoutMs?: () => number;
  /** 可选的统一 AI 请求增量空闲超时；未配置时沿用总超时。 */
  getAiRequestIdleTimeoutMs?: () => number;
  /** 可选的流式请求最大硬截止时长；未配置时不启用硬截止。 */
  getAiRequestHardDeadlineMs?: () => number | undefined;
  /** 判断当前请求是否仍然有效。 */
  isRequestActive?: () => boolean;
  /** 读取当前请求失效的统一来源；用于区分用户取消、超时和请求替换。 */
  getRequestCancelReason?: () => AiRequestCancelReason | undefined;
  /** 统一 AI 流程的 token telemetry 回调。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 中文：读取请求开始时使用的公共页面流式交付策略。 */
  getAiStreamPresentationPolicy?: () => AiStreamPresentationPolicy;
};

/** 中文：任务输入准备所需的领域依赖，不包含 Provider 和 transport 控制。 */
export type AiTaskPreparationDeps = AiTaskRequestContextDeps & {
  /** 上下文组装器。 */
  contextAssembler: ContextAssembler;
  /** 长短期记忆 Provider。 */
  memoryProvider: MemoryProvider;
  /** 面试卡片读取仓库。 */
  interviewCardRepository: InterviewCardRepository;
  /** 读取记忆配置。 */
  getMemoryConfig: () => MemoryConfig;
  /** 读取系统 Prompt。 */
  getSystemPrompt?: () => string;
  /** 读取当前面试上下文开关和文本。 */
  getInterviewContext?: () => { enabled: boolean; promptContext?: string };
  /** 记忆搜索降级时的业务回调。 */
  onMemorySearchDegraded?: (event: { reason: string }) => void;
  /** 中文：短期历史不可用时通知用户当前问题仍将发送。 */
  onShortTermMemoryDegraded?: () => void;
};

/** 中文：完整请求依赖仅在统一编排器内部组合，避免公共 transport 看到 QA 专用对象。 */
export type AiRequestDeps = AiTaskExecutionDeps & AiTaskPreparationDeps;

export type AiRequestMetadata = {
  /** 当前请求序号。 */
  requestId: number;
  /** 当前面试卡片标识。 */
  cardId?: string;
  /** 是否启用短期记忆。 */
  shortTermEnabled: boolean;
  /** 是否启用长期记忆。 */
  longTermEnabled: boolean;
  /** 选中的短期记忆数量。 */
  shortTermCount: number;
  /** 长期记忆检索数量上限。 */
  longTermTopK: number;
  /** 当前知识库条目数量。 */
  knowledgeBaseCount: number;
};

export type PromptDigestMeta = {
  /** 当前请求序号。 */
  requestId: number;
  /** 当前面试卡片标识。 */
  cardId?: string;
  /** 最终 Prompt 长度。 */
  promptLength: number;
  /** 短期记忆块数量。 */
  shortTermBlockCount: number;
  /** 长期记忆块数量。 */
  longTermBlockCount: number;
  /** 知识库块数量。 */
  knowledgeBaseCount: number;
};

export type BuildAiRequestLogStateResult = {
  requestMetadata: AiRequestMetadata;
  requestLogBase: AiRequestMetadata & { timeoutMs: number };
  buildPromptDigestMeta: (params: {
    promptLength: number;
    longTermBlockCount: number;
  }) => PromptDigestMeta;
};

export type ShortTermEntriesBuilder = (
  repository: InterviewCardRepository,
  cardId: string | undefined,
  shortTermN: number
) => ShortTermEntry[];

export type ShortTermEntryBuilder = (
  card: InterviewCardSnapshot
) => ShortTermEntry | null;
