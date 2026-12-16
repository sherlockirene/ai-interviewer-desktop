// Core AI types for provider-agnostic structured answering.

import type { AuthModelCapability } from 'shared/auth/types';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import type { AiStructuredOutputLevel } from 'shared/providers/types';
import type {
  RejectedContentPath,
  TaskResultQuality,
} from './resultQuality/taskResultQualityTypes';

/** AI 对话消息的角色。 */
export type AiMessageRole = 'system' | 'user' | 'assistant';

/** 跨 Provider 复用的标准化对话消息。 */
export type AiMessage = {
  /** 消息角色。 */
  role: AiMessageRole;
  /** 消息正文。 */
  content: string;
  /** 可选的图片证据列表。 */
  images?: string[];
};

export type AiRequestCancelPolicy = 'supersede' | 'parallel';

/** Provider 请求来源；server 请求参与计费，byok 请求不参与平台计费。 */
export type AiProviderSource = 'byok' | 'server';

/** AI 请求的并发、分组和任务路由元数据。 */
export type AiRequestMeta = {
  /** 用于取消和状态隔离的稳定作用域键。 */
  scopeKey?: string;
  /** 用于 telemetry 和请求分组的业务分组标识。 */
  groupId?: string;
  /** 触发本次请求的稳定任务类型。 */
  taskType?: AiTaskType;
  /** 同一作用域出现新请求时的取消策略。 */
  cancelPolicy?: AiRequestCancelPolicy;
};

export type AiTaskType =
  | 'interview-answer'
  | 'interview-context-resume'
  | 'interview-context-job'
  /** 复盘单卡解析任务，用于生成单张抽卡的复习重点。 */
  | 'replay-card-review'
  /** 复盘整场解析任务，用于汇总多张抽卡的复习计划。 */
  | 'replay-session-review'
  /** 用户确认方向后独立生成完整复习计划的任务。 */
  | 'review-plan-generation'
  /** 计划级诊断任务，只解释证据并提出行动意图。 */
  | 'review-plan-diagnosis'
  /** 计划级调整任务，只生成待校验的候选补丁。 */
  | 'review-plan-adjustment'
  /** 面试官单题评分任务，用于评价当前候选人回答并生成下一题草稿。 */
  | 'interviewer-candidate-assessment'
  /** 面试官换题任务，只生成新的下一题草稿而不重复评分。 */
  | 'interviewer-next-question-suggestion'
  /** 面试官首题生成任务，用于空会话按上下文创建第一张完整卡片。 */
  /** 模拟面试问题生成任务。 */
  | 'mock-interview-question'
  | 'interviewer-first-question'
  /** 面试官整轮评价任务，用于聚合候选人本场所有单题评分。 */
  | 'interviewer-session-review';

/** AI 任务对响应速度的要求，只参与资源默认值计算。 */
export type AiTaskLatencyClass = 'realtime' | 'interactive' | 'background';

/** 中文：用户针对正式 Binding、模型和任务保存的参数覆盖。 */
export type AiTaskParameterOverride = {
  /** 中文：该任务及 Binding/模型的思考偏好；缺省继承全局。 */
  reasoning?: AiReasoningPreference;
  /** 本次任务允许生成的 token 总上限，包含思考与最终回答；缺省继承全局设置。 */
  maxOutputTokens?: number;
  /** 中文：迁移保留的输入上限；只参与统一预算计算，不作为单独 UI 控件。 */
  inputCeilingTokens?: number;
  /** 任务期望使用的模型总上下文窗口 token 数。 */
  contextWindowTokens?: number;
};

/** 中文：按正式 Binding 身份、模型和任务分层保存的参数；隔离来源及凭据。 */
export type AiTaskParameterConfig = Record<
  string,
  Record<string, Partial<Record<AiTaskType, AiTaskParameterOverride>>>
>;

/** 中文：用户设置的思考意图，与 Provider 协议及最终有效值分离。 */
export type AiReasoningPreference = {
  /** 中文：模型默认不是关闭；任务字段缺省表示继承全局。 */
  mode: 'model_default' | 'enabled' | 'disabled';
  /** 中文：明确支持的离散档位；缺省采用模型默认档位。 */
  effort?: 'low' | 'medium' | 'high' | 'max';
  /** 中文：可选思考预算，不能当作思考强度。 */
  budgetTokens?: number;
};

/**
 * Input payload for a structured Q&A request.
 */
export type AiQuestionExecutionMode = 'multimodal_direct' | 'ocr_then_text';

export type AiQuestionEvidenceSource = 'screenshot' | 'upload' | 'paste';

export type AiQuestionImageEvidence = {
  /** 证据类型。 */
  kind: 'image';
  /** 图片 MIME 类型。 */
  mime: string;
  /** 证据来源。 */
  source: AiQuestionEvidenceSource;
  /** 图片引用或数据地址。 */
  imageRef: string;
};

export type AiQuestionFileTextEvidence = {
  /** 证据类型。 */
  kind: 'file_text';
  /** 文件 MIME 类型。 */
  mime: string;
  /** 证据来源。 */
  source: AiQuestionEvidenceSource;
  /** 文件提取出的文本。 */
  text: string;
};

export type AiQuestionInputEvidence =
  | AiQuestionImageEvidence
  | AiQuestionFileTextEvidence;

export type AiRequestReasoning = {
  /** 中文：是否要求 Provider 启用深度思考并暴露 reasoning 内容。 */
  enabled: boolean;
  /** 中文：可选的思考强度；只有能力 Profile 支持时才发送。 */
  effort?: 'low' | 'medium' | 'high' | 'max';
  /** 中文：可选的思考预算 token；只有 Provider 能表达时才发送。 */
  budgetTokens?: number;
};

/**
 * 供应商可执行的 JSON Schema。
 * 字段语义由具体任务定义，公共 AI 层只负责原样跨边界传递。
 */
export type AiOutputJsonSchema = Record<string, unknown>;

/** 中文：公共采样参数；不包含任何 Provider 原始字段名。 */
export type AiSamplingOptions = {
  /** 中文：随机性控制，通常范围为 0 到 2。 */
  temperature?: number;
  /** 中文：累计概率采样范围，通常范围为 0 到 1。 */
  topP?: number;
  /** 中文：生成命中任一序列后停止。 */
  stop?: string[];
};

/** 单次 AI 请求的资源约束；未声明时供应商保持原有默认行为。 */
export type AiRequestResourcePolicy = {
  /** 中文：完整发送文本的估算，不包含图片 token 或精确供应商计数。 */
  estimatedInputTokens?: number;
  /** 中文：明确估算范围，避免 debug 把文本估算当成全请求精确值。 */
  inputEstimateScope?: 'text_only';
  /** 中文：校验用总窗口上限；不是 Ollama 本次实际申请的运行窗口。 */
  contextWindowLimitTokens?: number;
  /** 中文：总生成意图要求思考和回答共同受限；执行前必须校验协议支持。 */
  generationLimitScope?: 'total';
  /** 中文：公共层给分离型协议分配的回答额度，不由 Adapter 重新计算。 */
  maxAnswerTokens?: number;
  /** 应用侧允许发送给模型的最大输入 token 数。 */
  inputBudgetTokens?: number;
  /** 当前任务申请的上下文窗口 token 数。 */
  contextWindowTokens?: number;
  /** 明确要求 Provider 执行的最大输出 token 数；与输入预算预留相互独立。 */
  maxOutputTokens?: number;
  /** 当前任务的延迟等级。 */
  latencyClass?: AiTaskLatencyClass;
};

/** 中文：准备输入之前冻结的非敏感选择；密钥仍仅由 Preload 按凭据身份读取。 */
export type AiRequestSelectionSnapshot = {
  /** 中文：设置唯一真相源选定的具体服务、来源、模型和凭据引用。 */
  binding: Readonly<CapabilityBinding>;
  /** 中文：同一来源和凭据下的已知模型目录；缺省保持未知。 */
  availableModels?: readonly string[];
  /** 中文：绑定模型的能力声明，不串用另一来源或凭据。 */
  modelCapability?: AuthModelCapability;
  /** 中文：与预算共同解析后冻结的有效任务思考意图，缺省表示不传协议参数。 */
  reasoning?: Readonly<AiRequestReasoning>;
  /** 中文：公开地址配置，不包含 API Key。 */
  baseUrl?: string;
};

/**
 * 中文：业务和 Provider 之间共享的生成意图。
 * Provider 原始字段必须由 Adapter 生成，不能进入该结构。
 */
export type AiGenerationIntent = {
  /** 中文：当前任务希望采用的思考方式。 */
  reasoning?: AiRequestReasoning;
  /** 中文：当前任务的采样偏好。 */
  sampling?: AiSamplingOptions;
  /** 中文：当前任务声明的资源约束。 */
  resourcePolicy?: AiRequestResourcePolicy;
  /** 中文：当前任务要求的结构化输出 Schema。 */
  outputJsonSchema?: AiOutputJsonSchema;
};

/**
 * 中文：统一生成意图预检后的安全诊断摘要；只允许跨 Provider 传递省略原因，
 * 不携带 Prompt、密钥或供应商原始字段。
 */
export type AiGenerationIntentResolutionMetadata = {
  /** 中文：因能力不支持或无法确认而省略的通用参数路径。 */
  omitted: string[];
  /** 中文：不阻断请求的能力告警。 */
  warnings: string[];
};

export type AiQuestionInput = {
  /** 中文：最终输入的上下文用量估算。 */
  contextUsage?: import(
    './taskSpecs/interviewContextUsage'
  ).InterviewContextUsage;
  /** 中文：可按完整条目选择的长期检索资料及其消息位置。 */
  longTermMemory?: {
    /** 中文：资料对应的消息索引。 */ messageIndex: number;
    /** 中文：按检索相关性排序的完整正文片段。 */ chunks: string[];
    /** 中文：与正文逐项对应的可选来源信息。 */ details?: Array<{
      source?: string;
      score?: number;
      contextExpanded?: boolean;
      pageNumber?: number;
      sectionPath?: string[];
    }>;
  };
  /** 中文：发送前裁剪结果，不包含资料正文。 */
  contextBudgetReport?: {
    /** 中文：未使用的历史问答轮数。 */ removedShortTermTurns: number;
    /** 中文：未使用的检索资料条目数。 */ removedLongTermBlocks: number;
  };
  /** 中文：消息数组开头属于短期记忆的消息数，仅供问答任务按轮次裁剪。 */
  shortTermMessageCount?: number;
  /** 中文：与资源意图同时冻结的请求选择；不在异步准备后重新选路。 */
  selectionSnapshot?: AiRequestSelectionSnapshot;
  /** 当前任务需要附加在最终问题后的输出指令；由 TaskSpec 负责提供。 */
  taskInstructions?: string;
  /** 当前任务的用户问题或业务输入。 */
  question: string;
  /** 任务可选的上下文文本。 */
  context?: string;
  /** 任务使用的系统级指令。 */
  systemPrompt?: string;
  /** 注入系统指令的面试上下文。 */
  interviewContext?: string;
  /** 可选的标准化对话消息，适合缓存友好的多轮请求。 */
  messages?: AiMessage[];
  /** 用于运行时并发和 telemetry 路由的请求元数据。 */
  requestMeta?: AiRequestMeta;
  /** 多模态问题的执行模式。 */
  executionMode?: AiQuestionExecutionMode;
  /** 当前任务携带的图片或文件证据。 */
  inputEvidence?: readonly AiQuestionInputEvidence[];
} & AiGenerationIntent;

/** 统一文本任务入口允许直接传入文本，也允许传入结构化问题和上下文。 */
export type AiTextTaskInput = string | AiQuestionInput;

/** QA 任务最终向业务层暴露的结构化答案；不属于 Provider transport 边界。 */
export type AiAnswer = {
  /** QA 答案摘要。 */
  summary: string;
  /** QA 答案的关键点列表。 */
  keyPoints: string[];
  /** QA 答案解释。 */
  explanation: string;
  /** 任务层可展示的 reasoning 文本。 */
  reasoning?: string;
  /** Provider 返回的 token 用量。 */
  usage?: AiUsage;
  /** 用于 UI 展示的 Provider 标识。 */
  provider?: {
    /** Provider 的稳定内部标识。 */
    id: string;
    /** Provider 的展示名称。 */
    displayName: string;
  };
  /** 实际完成请求的模型标识。 */
  model?: string;
  /** QA 任务的内容质量；partial 仍是可展示结果。 */
  quality?: TaskResultQuality;
  /** QA 字段清洗的接受与拒绝诊断，仅用于 Debug 和展示适配。 */
  qualityDiagnostics?: {
    /** 清洗后保留的有效字段路径。 */
    acceptedPaths: string[];
    /** 清洗时丢弃的字段及原因。 */
    rejectedPaths: RejectedContentPath[];
    /** 有效但未进入核心完整度计算的扩展字段。 */
    extensionPaths: string[];
  };
};

export type AiAnswerField = 'summary' | 'keyPoints' | 'explanation';

export type AiAnswerFieldPhase = 'pending' | 'streaming' | 'done';

export type AiAnswerFieldStatusPatch = Partial<
  Record<AiAnswerField, AiAnswerFieldPhase>
>;

/** QA 任务把原始流投影为 UI 字段更新时使用的任务层增量。 */
export type AiAnswerDelta = Partial<AiAnswer> & {
  /** QA 字段的流式阶段变化。 */
  fieldStatus?: AiAnswerFieldStatusPatch;
  /** 任务层展示的 reasoning 状态。 */
  reasoning?: string;
};

/** Provider transport 产生的原始文本增量；不含任何业务字段。 */
export type AiRawResultDelta = {
  /** 本次增量文本。 */
  text: string;
  /** 当前累计的 Provider reasoning 状态。 */
  reasoning?: string;
};

/** Provider transport 的统一完成状态。 */
export type AiProviderCompletionState =
  | 'completed'
  | 'truncated'
  | 'aborted'
  | 'unknown';

/** Provider transport 的完成状态和供应商原始结束原因。 */
export type AiProviderCompletion = {
  /** 统一后的传输完成状态，不携带任务业务语义。 */
  state: AiProviderCompletionState;
  /** 供应商协议返回的原始结束原因。 */
  finishReason?: string;
};

/** 统一 AI 请求取消来源；所有文本任务共享该生命周期语义。 */
export type AiRequestCancelReason = 'user_interrupt' | 'timeout' | 'superseded';

/** 中文：控制文本 AI 请求使用等待协议还是流式协议，不表示具体业务任务类型。 */
export type AiTaskExecutionMode = 'wait' | 'stream';

/**
 * 中文：一次 AI transport 请求冻结的公共生命周期计时策略。
 *
 * 该策略由调用方在请求开始前读取配置并冻结，公共执行层只按策略计时，
 * 不读取设置、不选择 Provider，也不区分 QA、提取或复盘任务。
 */
export type AiRequestTimingPolicy = {
  /** 中文：本次请求采用等待还是流式 transport。 */
  mode: AiTaskExecutionMode;
  /** 中文：等待型请求的总执行时限，单位为毫秒。 */
  totalTimeoutMs?: number;
  /** 中文：流式请求首次有效文本或 reasoning 活动的时限，单位为毫秒。 */
  firstActivityTimeoutMs?: number;
  /** 中文：流式请求两次有效活动之间允许的最大空闲时间，单位为毫秒。 */
  idleTimeoutMs?: number;
  /** 中文：流式请求不可被活动重置的最大硬截止时长，单位为毫秒。 */
  hardDeadlineMs?: number;
};

/** 公共超时发生的请求阶段。 */
export type AiTimeoutPhase =
  | 'total'
  | 'first_token'
  | 'idle'
  /** 流式请求显式配置的最大执行时长。 */
  | 'hard_deadline';

/** 统一 AI 请求的最终生命周期结果，用于跨层 Debug。 */
export type AiRequestOutcome =
  | 'completed'
  | 'timeout'
  | 'cancelled'
  | 'superseded'
  | 'provider_transport'
  | 'task_schema'
  | 'task_interpret';

/** AI 请求 Debug 使用的公共生命周期和能力诊断。 */
export type AiRequestDebugDiagnostics = {
  /** 请求最终生命周期结果。 */
  outcome: AiRequestOutcome;
  /** Provider transport 实际开始时间。 */
  startedAt?: string;
  /** Provider transport 完成或失败时间。 */
  endedAt?: string;
  /** Provider transport 被取消或超时中止的时间。 */
  abortedAt?: string;
  /** 最后一次收到文本增量的时间。 */
  lastContentAt?: string;
  /** 原始文本或已收到部分文本的字符长度。 */
  rawTextLength?: number;
  /** 请求中止来源。 */
  cancelReason?: AiRequestCancelReason;
  /** 公共超时发生的阶段。 */
  timeoutPhase?: AiTimeoutPhase;
  /** 本次请求配置的超时时间，单位为毫秒。 */
  timeoutMs?: number;
  /** 本次请求实际经过的时间，单位为毫秒。 */
  elapsedMs?: number;
  /** Provider 是否收到最终完成帧。 */
  providerCompleted?: boolean;
  /** Provider 实际采用的结构化输出能力等级。 */
  structuredOutputMode?: AiStructuredOutputLevel;
};

/** 统一 AI 任务失败阶段；用于区分传输、Schema 和业务解释。 */
export type AiTaskFailurePhase =
  | 'provider_transport'
  | 'task_schema'
  | 'task_interpret';

/** 业务结果交付失败阶段；用于区分持久化失败和 Handler 自身失败。 */
export type AiTaskDeliveryFailurePhase = 'persistence' | 'handler';

/** 用户可见终态使用的错误来源；用于区分错误最初出现在哪一层。 */
export type AiTaskFailureOrigin =
  | 'provider'
  | 'task_contract'
  | 'lifecycle'
  | 'delivery'
  | 'persistence'
  | 'presentation';

/** 跨 Provider、跨任务统一使用的错误类别。 */
export type AiTaskFailureCategory =
  | 'configuration'
  | 'authentication'
  | 'network'
  | 'rate_limit'
  | 'timeout'
  | 'invalid_result'
  | 'cancelled'
  | 'superseded'
  | 'persistence'
  | 'unknown';

/** 保留错误来源和真实请求身份的公共错误信封。 */
export type AiTaskFailureEnvelope = {
  /** 错误最初出现的架构层。 */
  origin: AiTaskFailureOrigin;
  /** 用户反馈和状态聚合使用的稳定错误类别。 */
  category: AiTaskFailureCategory;
  /** 当前错误可关联的真实任务、Provider、模型和请求作用域。 */
  context?: Partial<AiTaskRequestContext>;
  /** 现有公共错误码；缺少稳定错误码时为空。 */
  code?: string;
  /** 面向诊断的稳定原因；不得用于反向猜测 Provider。 */
  reason?: string;
  /** 原始错误只供 Debug 和日志使用，不直接显示给用户。 */
  cause: unknown;
};

/** 统一 AI 任务流的错误载荷；不携带任何业务任务字段。 */
export type AiTaskStreamError = {
  /** 稳定的 transport 或运行时错误码。 */
  code: string;
  /** 是否由公共超时包装器生成的错误。 */
  __aiTimeout?: true;
  /** 失败发生在 Provider、任务 Schema 或业务解释阶段。 */
  aiTaskPhase?: AiTaskFailurePhase;
  /** 当前请求的取消来源。 */
  cancelReason?: AiRequestCancelReason;
  /** 公共超时发生的阶段。 */
  timeoutPhase?: AiTimeoutPhase;
  /** 本次请求配置的超时时间，单位为毫秒。 */
  timeoutMs?: number;
  /** 本次请求实际经过的时间，单位为毫秒。 */
  elapsedMs?: number;
  /** 面向诊断的错误原因。 */
  reason?: string;
  /** 可展示或记录的错误消息。 */
  message?: string;
  /** 是否允许调用方重试。 */
  retryable?: boolean;
  /** 供应商流式诊断信息。 */
  streamDebug?: unknown;
  /** 供应商返回的输入、输出 token 用量。 */
  providerUsage?: {
    /** 供应商报告的输入 token 数。 */
    inputQuantity: number;
    /** 供应商报告的输出 token 数。 */
    outputQuantity: number;
  };
  /** 请求失败时仍用于 Debug 关联的公共请求上下文。 */
  requestContext?: Partial<AiTaskRequestContext>;
};

/** 统一 AI 任务流的一次性回退载荷。 */
export type AiTaskStreamFallback = {
  /** 回退原因；当前只允许流式 transport 失败。 */
  reason: 'stream_failed';
  /** 可选的供应商或网络错误消息。 */
  message?: string;
};

/** 流会话可用的取消强度。 */
export type AiTaskStreamCancelMode = 'hard' | 'soft';

/** 统一任务流的事件；任务层只接收 Provider 原始文本和生命周期信号。 */
export type AiTaskStreamEvent =
  | { type: 'text-delta'; delta: AiRawResultDelta }
  | { type: 'fallback'; fallback: AiTaskStreamFallback }
  | { type: 'done'; result: AiProviderTransportResult }
  | { type: 'error'; error: AiTaskStreamError };

/** 统一任务流会话的取消和订阅控制。 */
export type AiTaskStreamSession = {
  /** 取消动作采用硬取消还是软取消。 */
  cancelMode: AiTaskStreamCancelMode;
  /** 终止当前任务请求。 */
  cancel: () => void;
  /** 移除当前任务的事件订阅。 */
  unsubscribe: () => void;
};

/** 从 renderer 传给 preload AI 层的取消原因。 */
export type AiCancelReason = 'user_interrupt' | 'timeout' | 'superseded';

export type AiCancelOptions = {
  /** 需要取消的任务作用域；未提供时使用默认作用域。 */
  scopeKey?: string;
};

/** AiService 生成并跨层传递的规范请求信封。 */
export type AiRequestEnvelope = {
  /** 任务使用的系统指令。 */
  systemInstruction: string;
  /** 当前任务的用户问题。 */
  userQuestion: string;
  /** 可选的独立上下文文本。 */
  context?: string;
  /** 最终发送给 Provider 的渲染后文本。 */
  renderedPrompt: string;
  /** 最终发送给 Provider 的标准化消息。 */
  normalizedMessages: AiMessage[];
  /** 跟随请求信封跨边界传递的任务资源约束。 */
  resourcePolicy?: AiRequestResourcePolicy;
  /** 跟随请求信封跨边界传递的任务 JSON 输出结构。 */
  outputJsonSchema?: AiOutputJsonSchema;
};

/** 统一执行核心最终用量的来源。 */
export type AiUsageSource = 'provider' | 'telemetry_fallback' | 'zero';

export type AiUsage = {
  /** 用量单位；当前统一为 token。 */
  unit: 'token';
  /** 仅能获得总量时保留的 token 数；优先使用输入和输出分量。 */
  quantity?: number;
  /** 输入 token 数。 */
  inputQuantity?: number;
  /** 输出 token 数。 */
  outputQuantity?: number;
  /** 当前统一将 reasoning token 计入 outputQuantity，暂不单独计量。 */
  /** 多模态请求的文本输入 token 数。 */
  textInputTokens?: number;
  /** 多模态请求的图像输入 token 数。 */
  imageInputTokens?: number;
  /** 多模态请求的音频输入 token 数。 */
  audioInputTokens?: number;
  /** 多模态请求的视频输入 token 数。 */
  videoInputTokens?: number;
  /** Provider 报告的缓存输入 token 数。 */
  cachedInputTokens?: number;
  /** Provider 返回的原始用量对象。 */
  rawUsagePayload?: unknown;
};

export type AiTokenTelemetrySource =
  /** 请求开始时仅有公共估算值。 */
  | 'estimated'
  /** Provider 返回了原生用量。 */
  | 'provider_usage'
  /** Provider 只返回总量，无法完整拆分输入和输出。 */
  | 'fallback_total_only';

export type AiTokenTelemetry = {
  /** 请求实际使用的模型；请求结束前可先记录已解析的目标模型。 */
  model?: string;
  /** 请求实际采用的 Provider 来源；与 token 用量 source 字段含义不同。 */
  providerSource?: AiProviderSource;
  /** 请求开始时根据最终 rendered prompt 得到的输入 token 估算。 */
  estimatedInputTokens: number;
  /** 请求开始时根据任务资源策略得到的输出 token 估算。 */
  estimatedOutputTokens: number;
  /** Provider 或公共原始内容观察得到的实际输入 token。 */
  actualInputTokens?: number;
  /** Provider 或公共原始内容观察得到的实际输出 token。 */
  actualOutputTokens?: number;
  /** 多模态请求中实际使用的文本输入 token。 */
  actualTextInputTokens?: number;
  /** 多模态请求中实际使用的图像输入 token。 */
  actualImageInputTokens?: number;
  /** 多模态请求中实际使用的音频输入 token。 */
  actualAudioInputTokens?: number;
  /** 多模态请求中实际使用的视频输入 token。 */
  actualVideoInputTokens?: number;
  /** Provider 报告的缓存输入 token。 */
  actualCachedInputTokens?: number;
  /** Provider 返回的原始用量对象；仅用于诊断和审计。 */
  rawUsagePayload?: unknown;
  /** 当前快照的 token 数值来源。 */
  source: AiTokenTelemetrySource;
  /** 用于页面展示和 Debug 关联的 Provider 信息。 */
  provider?: { id: string; displayName: string };
};

/** 请求级 telemetry 快照；discarded 终态没有可展示快照。 */
export type AiTokenTelemetrySnapshot = AiTokenTelemetry | null;

export type AiTokenTelemetryFilter = {
  /** 需要精确读取的单次 AI 请求键。 */
  requestKey?: string;
  /** 需要读取的会话或请求作用域键。 */
  scopeKey?: string;
  /** 需要读取的业务统计分组；只用于明确的聚合查询。 */
  groupId?: string;
  /** 需要读取的任务类型；仅用于明确的任务聚合。 */
  taskType?: AiTaskType;
};

/** 允许使用 prompt 或标准化消息调用 Provider 的请求结构。 */
export type AiProviderRequest = {
  /** 兼容单文本调用的渲染后 prompt。 */
  prompt?: string;
  /** 已由任务层组装的规范请求信封。 */
  envelope?: AiRequestEnvelope;
  /** 服务端签发的 egress 认证信息。 */
  egressAuth?: {
    /** 需要注入 Provider 请求的认证请求头。 */
    headers?: Record<string, string>;
    /** 需要追加到 Provider URL 的认证查询参数。 */
    query?: Record<string, string>;
  };
  /** Claude 等 Provider 可用的预填充内容。 */
  prefill?: string;
  /** 中文：统一执行核心在计费前预检后冻结的有效生成意图。 */
  resolvedGenerationIntent?: AiGenerationIntent;
  /** 中文：有效意图对应的省略与告警诊断，供 Provider Debug 使用。 */
  generationIntentDiagnostics?: AiGenerationIntentResolutionMetadata;
} & AiGenerationIntent;

/** 跨 Renderer、Preload、Provider trace 和 Debug 关联一次文本 AI 请求的公共上下文。 */
export type AiTaskRequestContext = {
  /** 本次请求的唯一运行键，用于 telemetry、Debug 和去重。 */
  requestKey: string;
  /** 当前请求所属的任务类型。 */
  taskType?: AiTaskType;
  /** 取消和并发隔离作用域；不同会话可以并行。 */
  scopeKey?: string;
  /** 可选的业务统计分组，不作为唯一请求身份。 */
  groupId?: string;
  /** 实际完成请求的 Provider。 */
  provider?: { id: string; displayName: string };
  /** Provider 稳定标识；即使没有返回展示名称，失败记录也可关联。 */
  providerId?: string;
  /** 实际完成请求的模型。 */
  model?: string;
  /** Provider 来源；server 走计费，byok 不计费。 */
  source?: AiProviderSource;
  /** Server 控制面或客户端请求的关联 trace。 */
  traceId?: string;
  /** Provider 原生请求标识。 */
  providerRequestId?: string;
};

/**
 * 供应商 transport 层返回值；只携带协议数据和运行元数据，不包含业务问答字段。
 */
export type AiProviderTransportResult = {
  /** 供应商返回的完整文本，交给具体任务自己的解析器处理。 */
  rawText: string;
  /** 供应商返回的 reasoning 内容；不参与任务字段校验。 */
  reasoning?: string;
  /** 供应商实际使用的模型标识。 */
  model?: string;
  /** 供应商原生请求标识，用于计费、审计和 debug 关联。 */
  providerRequestId?: string;
  /** 供应商请求的统一完成状态。 */
  completion?: AiProviderCompletion;
  /** 供应商报告的 token 或其他用量。 */
  usage?: AiUsage;
  /** 统一执行核心最终确定的用量来源；原始 Provider transport 结果通常不设置。 */
  usageSource?: AiUsageSource;
  /** Provider 展示信息；不属于任务业务结果。 */
  provider?: {
    /** Provider 的稳定内部标识。 */
    id: string;
    /** Provider 的展示名称。 */
    displayName: string;
  };
  /** 执行层补充的公共请求上下文；Provider 不负责生成其中的任务语义。 */
  requestContext?: AiTaskRequestContext;
  /** Provider transport 产生的内部 debug 信息。 */
  _streamDebug?: unknown;
};
