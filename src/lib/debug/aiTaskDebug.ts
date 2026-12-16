import {
  buildAiRequestDebugDiagnostics,
  normalizeAiTaskRequestContext,
  readAiProviderUsageFromFailure,
} from 'lib/ai/aiTaskFailure';
import type {
  RejectedContentPath,
  TaskQualityGroupResult,
} from 'lib/ai/resultQuality/taskResultQuality';
import type { TaskResultQuality } from 'lib/ai/resultQuality/taskResultQuality';
import type { AiStreamDeliveryStats } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type {
  AiProviderCompletion,
  AiProviderTransportResult,
  AiRequestDebugDiagnostics,
  AiRequestResourcePolicy,
  AiTaskDeliveryFailurePhase,
  AiTaskParameterOverride,
  AiTaskType,
  AiTokenTelemetry,
  AiUsage,
  AiUsageSource,
} from 'lib/ai/types';
import { toAiTaskDebugError } from './aiTaskDebugError';

/** 所有文本 AI 任务共用的 Prompt 安全诊断信息，不保存 Prompt 正文。 */
export type AiTaskPromptDiagnostics = {
  /** 发起请求的稳定任务类型。 */
  taskType: AiTaskType;
  /** 可定位具体规则与示例版本的稳定 Prompt 契约版本。 */
  promptContractVersion?: string;
  /** 当前请求是否携带非空系统 Prompt。 */
  systemPromptPresent: boolean;
  /** 系统 Prompt 的字符长度，用于识别意外截断。 */
  systemPromptLength: number;
  /** 系统 Prompt 的 SHA-256，用于核对具体版本但不泄露正文。 */
  systemPromptHash?: string;
  /** 当前请求资源预算的安全诊断，不包含 Prompt 与业务正文。 */
  resourcePolicy?: {
    /** 用户保存的原始自定义值；自动模式下省略。 */
    configured?: AiTaskParameterOverride;
    /** 公共解析器裁剪后交给请求链路的最终值。 */
    final: AiRequestResourcePolicy;
    /** 依据实际发送文本估算的输入 token 数。 */
    estimatedInputTokens: number;
    /** 最终值的来源。 */
    source: 'automatic' | 'custom' | 'realtime_unchanged';
    /** 当前模型是否声明了可校验的上下文窗口。 */
    modelCapabilityKnown: boolean;
    /** 自定义值是否因模型能力上限而被裁剪。 */
    clamped: boolean;
    /** Provider Adapter 是否会发送运行时上下文窗口参数。 */
    runtimeContextWindowConfigurable: boolean;
    /** 无法完整解析时的稳定原因。 */
    reason?: 'model_capability_unknown';
  };
};

/** 所有任务共用的结果质量诊断；核心完整度由具体 TaskSpec 解释器提供。 */
export type AiTaskQualityDebugDiagnostics = {
  /** 本次请求实际使用的 Prompt 契约版本。 */
  promptContractVersion?: string;
  /** 本次结果实际使用的质量契约版本。 */
  qualityContractVersion: string;
  /** 有效内容状态；partial 仍属于可按任务规则交付的结果。 */
  state: 'empty' | 'partial' | 'complete';
  /** 稳定核心业务字段的覆盖百分比。 */
  corePercentage: number;
  /** 各稳定业务分组的覆盖结果。 */
  groupResults: TaskQualityGroupResult[];
  /** 清洗后保留的有效叶子字段路径。 */
  acceptedPaths: string[];
  /** 清洗时丢弃的路径及稳定原因。 */
  rejectedPaths: RejectedContentPath[];
  /** 有效但未进入核心完整度分母的字段路径。 */
  extensionPaths: string[];
};

/** Debug 中 token 用量的统一表示；缺失值保持缺失，不伪造 Provider 数据。 */
export type AiTaskDebugTokenUsage = {
  /** 输入 token 数；无法拆分时省略。 */
  input?: number;
  /** 输出 token 数；无法拆分时省略。 */
  output?: number;
  /** 只有总量时保留的 token 数。 */
  total?: number;
  /** 用量来源，用于区分 Provider 原生值和公共估算。 */
  source: AiUsageSource;
};

/** Debug 中 Provider transport 的统一安全摘要。 */
export type AiTaskTransportDebug = {
  /** 实际完成请求的 Provider 展示信息。 */
  provider?: { id: string; displayName: string };
  /** 实际完成请求的模型。 */
  model?: string;
  /** Provider 原生请求标识。 */
  providerRequestId?: string;
  /** Provider 统一完成状态。 */
  completion?: AiProviderCompletion;
  /** Provider 原生或执行核心归一化后的用量。 */
  usage?: AiUsage;
  /** 用量最终来源。 */
  usageSource?: AiUsageSource;
};

/** 结果交给业务层后的可观察处理状态。 */
export type AiTaskDebugDelivery = {
  /** 是否已经把有效结果交给用户界面。 */
  displayed: boolean;
  /** 是否已经执行唯一业务持久化提交。 */
  persisted: boolean;
  /** 业务交付失败阶段；Provider 已完成时用于区分持久化与 Handler 错误。 */
  errorPhase?: AiTaskDeliveryFailurePhase;
};

/** Debug 记录中的请求身份；请求尚未进入 Provider 时 requestKey 可以暂缺。 */
export type AiTaskDebugRequestContext = Omit<
  import('lib/ai/types').AiTaskRequestContext,
  'requestKey' | 'taskType'
> & {
  /** 当前请求的稳定任务类型。 */
  taskType: AiTaskType;
  /** 已进入公共执行器的请求唯一键。 */
  requestKey?: string;
};

/** 公共请求 Debug 的生命周期状态；不携带具体任务字段语义。 */
export type AiTaskDebugLifecycle =
  | 'completed'
  | 'partial'
  | 'failed'
  | 'cancelled'
  | 'timeout'
  | 'superseded'
  | 'discarded';

/** 所有文本 AI 请求共用的最终业务 Debug 记录。 */
export type AiTaskDebugRecord = {
  /** 本次请求的任务、作用域、Provider 和 trace 关联信息。 */
  requestContext: AiTaskDebugRequestContext;
  /** Debug 记录生成时间。 */
  timestamp: string;
  /** 交给 TaskSpec 前的业务输入；由调用方负责脱敏。 */
  rawInput: string;
  /** Provider 返回的完整原始文本。 */
  rawOutput?: string;
  /** Provider 返回的 reasoning 文本。 */
  reasoning?: string;
  /** Provider transport 的公共安全摘要。 */
  transport?: AiTaskTransportDebug;
  /** TaskSpec 解释后的领域结果和质量诊断。 */
  interpretation?: {
    /** 已通过任务结果契约解释的领域结果。 */
    parsedResult?: unknown;
    /** 任务结果质量诊断；字段由对应 TaskSpec 提供。 */
    qualityDiagnostics?: AiTaskQualityDebugDiagnostics;
  };
  /** Prompt 的安全诊断摘要。 */
  promptDiagnostics?: AiTaskPromptDiagnostics;
  /** 公共请求生命周期和超时、取消诊断。 */
  requestDiagnostics?: AiRequestDebugDiagnostics;
  /** 公共 token 遥测最终值及其来源。 */
  telemetry?: AiTaskDebugTokenUsage;
  /** 公共页面交付统计；区分原始增量和实际交付快照。 */
  streamDelivery?: AiStreamDeliveryStats;
  /** 请求最终生命周期。 */
  lifecycle?: AiTaskDebugLifecycle;
  /** 结果是否展示和持久化。 */
  delivery?: AiTaskDebugDelivery;
  /** 仅供领域 Debug 的补充信息；公共层不解释其结构。 */
  business?: unknown;
  /** 统一归一化后的错误信息。 */
  error?: unknown;
};

/** 生成公共 AI Debug 记录的可选参数。 */
export type FormatAiTaskDebugDataOptions = {
  /** 本次请求的公共身份；缺省时从 rawResult 的执行上下文读取。 */
  requestContext?: Partial<AiTaskDebugRequestContext>;
  /** Provider 返回的统一原始 transport 结果。 */
  rawResult?: AiProviderTransportResult;
  /** 没有完整 rawResult 时补充的原始文本。 */
  rawOutput?: string;
  /** 没有完整 rawResult 时补充的 reasoning 文本。 */
  reasoning?: string;
  /** TaskSpec 解释后的领域结果。 */
  parsedResult?: unknown;
  /** 任务专属质量诊断。 */
  qualityDiagnostics?: AiTaskQualityDebugDiagnostics;
  /** 请求 Prompt 的安全诊断。 */
  promptDiagnostics?: AiTaskPromptDiagnostics;
  /** Provider、超时或任务解释阶段错误。 */
  error?: unknown;
  /** 公共请求 Debug 诊断；未提供时由 rawResult/error 推导。 */
  requestDiagnostics?: AiRequestDebugDiagnostics;
  /** 没有 Provider 用量时使用的公共遥测快照。 */
  tokenTelemetry?: AiTokenTelemetry;
  /** 公共页面交付统计；不把节流后的次数冒充原始流事件数。 */
  streamDelivery?: AiStreamDeliveryStats;
  /** 结果交给业务层后的处理状态。 */
  delivery?: AiTaskDebugDelivery;
  /** 明确的终态；未提供时根据 error 推导。 */
  lifecycle?: AiTaskDebugLifecycle;
  /** 任务专属 Debug 补充，不由公共层解释。 */
  business?: unknown;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** 将未知诊断中的字符串数组安全投影为公共 Debug 字段。 */
const readStringArray = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.every(item => typeof item === 'string')
    ? value
    : undefined;

/** 将未知诊断中的字段拒绝列表安全投影为公共 Debug 字段。 */
const readRejectedPathArray = (
  /** TaskSpec 结果契约提供的未知诊断值。 */
  value: unknown
): RejectedContentPath[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap(item => {
    if (!isRecord(item)) return [];
    return typeof item.path === 'string' && typeof item.reason === 'string'
      ? [
          {
            path: item.path,
            reason: item.reason as RejectedContentPath['reason'],
          },
        ]
      : [];
  });
};

/** 从统一 Outcome 提取所有任务共用的质量 Debug 结构，不读取任务字段。 */
export const buildAiTaskQualityDebugDiagnostics = (input: {
  /** TaskSpec 结果契约计算出的公共质量结果。 */
  quality?: TaskResultQuality;
  /** TaskSpec 附带的字段级诊断；结构由任务契约产生。 */
  diagnostics?: unknown;
  /** 当前请求使用的 Prompt 契约版本。 */
  promptContractVersion?: string;
}): AiTaskQualityDebugDiagnostics | undefined => {
  if (!input.quality) return undefined;
  const diagnostics = isRecord(input.diagnostics)
    ? input.diagnostics
    : undefined;
  return {
    ...(input.promptContractVersion
      ? { promptContractVersion: input.promptContractVersion }
      : {}),
    qualityContractVersion: input.quality.contractVersion,
    state: input.quality.state,
    corePercentage: input.quality.corePercentage,
    groupResults: input.quality.groups,
    acceptedPaths:
      readStringArray(diagnostics?.acceptedPaths) ??
      input.quality.acceptedPaths,
    rejectedPaths: readRejectedPathArray(diagnostics?.rejectedPaths) ?? [],
    extensionPaths:
      readStringArray(diagnostics?.extensionPaths) ??
      input.quality.extensionPaths,
  };
};

/** 从结果或错误中提取可安全写入 Debug 的公共请求身份。 */
const readRequestIdentity = (
  /** Provider 结果或错误中的未知请求上下文。 */
  value: unknown
): Partial<AiTaskDebugRequestContext> => {
  if (!isRecord(value)) return {};
  return normalizeAiTaskRequestContext(value.requestContext) ?? {};
};

/** 从失败对象的安全流快照恢复可记录的原始文本，不尝试解释任务字段。 */
export const recoverAiTaskRawResultFromFailure = (
  /** Provider、取消或超时错误。 */
  failure: unknown
):
  | Pick<AiProviderTransportResult, 'rawText' | 'reasoning' | '_streamDebug'>
  | undefined => {
  if (!isRecord(failure)) return undefined;
  const streamDebug = isRecord(failure.streamDebug)
    ? failure.streamDebug
    : undefined;
  const rawText =
    typeof streamDebug?.accumulatedContent === 'string'
      ? streamDebug.accumulatedContent
      : typeof failure.rawText === 'string'
        ? failure.rawText
        : undefined;
  if (!rawText || !rawText.trim()) return undefined;
  return {
    rawText,
    ...(typeof streamDebug?.reasoning === 'string'
      ? { reasoning: streamDebug.reasoning }
      : {}),
    ...(streamDebug ? { _streamDebug: streamDebug } : {}),
  };
};

/** 从 Provider 原生用量或公共遥测生成统一 Debug token 用量。 */
export const buildAiTaskTokenUsage = (
  /** Provider 最终返回的原始 transport 结果。 */
  rawResult?: AiProviderTransportResult,
  /** 没有 Provider 用量时的公共 token 遥测快照。 */
  fallbackTelemetry?: AiTokenTelemetry,
  /** 没有完整 transport 结果时携带 Provider 用量的失败对象。 */
  failure?: unknown
): AiTaskDebugTokenUsage | undefined => {
  const usage = rawResult?.usage ?? readAiProviderUsageFromFailure(failure);
  if (usage) {
    return {
      ...(typeof usage.inputQuantity === 'number'
        ? { input: usage.inputQuantity }
        : {}),
      ...(typeof usage.outputQuantity === 'number'
        ? { output: usage.outputQuantity }
        : {}),
      ...(typeof usage.quantity === 'number' ? { total: usage.quantity } : {}),
      source: rawResult?.usageSource ?? 'provider',
    };
  }

  if (!fallbackTelemetry) {
    return undefined;
  }

  const input =
    fallbackTelemetry.actualInputTokens ??
    fallbackTelemetry.estimatedInputTokens;
  const output =
    fallbackTelemetry.actualOutputTokens ??
    fallbackTelemetry.estimatedOutputTokens;
  if (!Number.isFinite(input) && !Number.isFinite(output)) {
    return undefined;
  }
  return {
    ...(Number.isFinite(input) ? { input } : {}),
    ...(Number.isFinite(output) ? { output } : {}),
    source: 'telemetry_fallback',
  };
};

const resolveLifecycle = (
  /** 已显式指定的生命周期。 */
  lifecycle: AiTaskDebugLifecycle | undefined,
  /** 公共请求诊断。 */
  requestDiagnostics: AiRequestDebugDiagnostics | undefined,
  /** 是否存在错误。 */
  hasError: boolean
): AiTaskDebugLifecycle | undefined => {
  if (lifecycle) return lifecycle;
  if (requestDiagnostics) {
    if (requestDiagnostics.outcome === 'timeout') return 'timeout';
    if (requestDiagnostics.outcome === 'cancelled') return 'cancelled';
    if (requestDiagnostics.outcome === 'superseded') return 'superseded';
    if (requestDiagnostics.outcome !== 'completed') return 'failed';
  }
  return hasError ? 'failed' : undefined;
};

/** 将任意文本任务的结果、诊断和交付状态格式化为公共 Debug 记录。 */
export const formatAiTaskDebugData = (
  /** 当前请求的稳定任务类型。 */
  taskType: AiTaskType,
  /** 已脱敏的业务输入文本。 */
  rawInput: string,
  /** 当前请求的可选公共和领域诊断。 */
  options: FormatAiTaskDebugDataOptions = {}
): AiTaskDebugRecord => {
  const requestDiagnostics =
    options.requestDiagnostics ??
    (options.rawResult || options.error
      ? buildAiRequestDebugDiagnostics({
          rawResult:
            options.rawResult ??
            recoverAiTaskRawResultFromFailure(options.error),
          error: options.error,
        })
      : undefined);
  const recoveredRawResult = options.rawResult
    ? undefined
    : recoverAiTaskRawResultFromFailure(options.error);
  const telemetry = buildAiTaskTokenUsage(
    options.rawResult,
    options.tokenTelemetry,
    options.error
  );
  const rawOutput =
    options.rawOutput ??
    options.rawResult?.rawText ??
    recoveredRawResult?.rawText;
  const reasoning =
    options.reasoning ??
    options.rawResult?.reasoning ??
    recoveredRawResult?.reasoning;
  const errorRequestIdentity = readRequestIdentity(options.error);
  const rawRequestIdentity = readRequestIdentity(options.rawResult);
  const requestContext: AiTaskDebugRequestContext = {
    ...errorRequestIdentity,
    ...rawRequestIdentity,
    ...(options.requestContext ?? {}),
    taskType,
  };
  const transport = options.rawResult
    ? {
        ...(options.rawResult.provider
          ? { provider: options.rawResult.provider }
          : {}),
        ...(options.rawResult.model ? { model: options.rawResult.model } : {}),
        ...(options.rawResult.providerRequestId
          ? { providerRequestId: options.rawResult.providerRequestId }
          : {}),
        ...(options.rawResult.completion
          ? { completion: options.rawResult.completion }
          : {}),
        ...(options.rawResult.usage ? { usage: options.rawResult.usage } : {}),
        ...(options.rawResult.usageSource
          ? { usageSource: options.rawResult.usageSource }
          : {}),
      }
    : (() => {
        const failureUsage = readAiProviderUsageFromFailure(options.error);
        if (!failureUsage) {
          return undefined;
        }
        const failureIdentity = readRequestIdentity(options.error);
        return {
          ...(failureIdentity.provider
            ? { provider: failureIdentity.provider }
            : {}),
          ...(failureIdentity.model ? { model: failureIdentity.model } : {}),
          ...(failureIdentity.providerRequestId
            ? { providerRequestId: failureIdentity.providerRequestId }
            : {}),
          usage: failureUsage,
          usageSource: 'provider' as const,
        };
      })();
  const interpretation =
    options.parsedResult !== undefined || options.qualityDiagnostics
      ? {
          ...(options.parsedResult !== undefined
            ? { parsedResult: options.parsedResult }
            : {}),
          ...(options.qualityDiagnostics
            ? { qualityDiagnostics: options.qualityDiagnostics }
            : {}),
        }
      : undefined;
  return {
    requestContext,
    timestamp: new Date().toISOString(),
    rawInput,
    ...(rawOutput !== undefined ? { rawOutput } : {}),
    ...(reasoning !== undefined ? { reasoning } : {}),
    ...(transport && Object.keys(transport).length > 0 ? { transport } : {}),
    ...(interpretation ? { interpretation } : {}),
    ...(options.promptDiagnostics
      ? { promptDiagnostics: options.promptDiagnostics }
      : {}),
    ...(requestDiagnostics ? { requestDiagnostics } : {}),
    ...(telemetry ? { telemetry } : {}),
    ...(options.streamDelivery
      ? { streamDelivery: options.streamDelivery }
      : {}),
    ...(resolveLifecycle(
      options.lifecycle,
      requestDiagnostics,
      options.error !== undefined
    )
      ? {
          lifecycle: resolveLifecycle(
            options.lifecycle,
            requestDiagnostics,
            options.error !== undefined
          ),
        }
      : {}),
    ...(options.delivery ? { delivery: options.delivery } : {}),
    ...(options.business !== undefined ? { business: options.business } : {}),
    ...(options.error !== undefined
      ? { error: toAiTaskDebugError(options.error) }
      : {}),
  };
};

const isDevMode = (): boolean => {
  const app =
    typeof window !== 'undefined'
      ? (window as unknown as { App?: { dev?: unknown } }).App
      : undefined;
  if (app?.dev) return true;
  return (
    typeof process !== 'undefined' && process.env?.NODE_ENV === 'development'
  );
};

/** 只在开发环境写入统一 AI 任务 Debug；生产环境保持无副作用。 */
export const writeAiTaskDebugFile = async (
  /** 要写入的公共 AI Debug 记录。 */
  payload: AiTaskDebugRecord
): Promise<void> => {
  if (!isDevMode()) return;
  try {
    const app =
      typeof window !== 'undefined'
        ? (
            window as unknown as {
              App?: {
                ai?: {
                  writeAiTaskDebugFile?: (data: unknown) => Promise<void>;
                };
              };
            }
          ).App
        : undefined;
    await app?.ai?.writeAiTaskDebugFile?.({
      ...payload,
      timestamp: payload.timestamp || new Date().toISOString(),
    });
  } catch {
    // Debug 不能影响请求和业务交付。
  }
};

/** 仅用于保证运行时未知对象不会被误当作公共 Debug 结构。 */
export const isAiTaskDebugRecord = (
  /** 待判断的未知 Debug 值。 */
  value: unknown
): value is AiTaskDebugRecord =>
  isRecord(value) &&
  isRecord(value.requestContext) &&
  typeof value.requestContext.taskType === 'string';
