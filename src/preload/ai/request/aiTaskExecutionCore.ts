import {
  type AiGenerationIntentResolution,
  createAiGenerationCapabilityError,
  extractAiGenerationIntent,
  resolveAiGenerationIntent,
} from 'lib/ai/aiGenerationIntent';
import { readAiProviderUsageFromFailure } from 'lib/ai/aiTaskFailure';
import { resolveAiRequestContextBudget } from 'lib/ai/context/aiContextBudget';
import type {
  AiTaskRequestContext as AiTaskResultRequestContext,
  AiTextTaskInput,
} from 'lib/ai/types';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import type { MeteredProviderResult } from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import {
  normalizeModelCapabilityEndpoint,
  resolveModelCapabilityProfile,
} from 'shared/ai/modelCapabilities';
// 执行单次 AI 请求的控制面、Provider transport 和成功收口路径。
import { preloadLogger } from '../../logger';
import { getUsageLedgerStore } from '../usage/UsageLedgerStore';
import { resolveAndFreeze } from '../usage/ledgerFreeze';
import type { AiCapabilityProviderContext } from './aiCapabilityExecution';
import { executeAiCapabilityOperation } from './aiCapabilityExecution';
import type { ActiveRequestContext } from './aiRequestContext';
import { normalizeReserveError } from './aiRequestHelpers';
import type {
  AiRequestRecord,
  MutableAiRequestState,
} from './aiRequestManager';
import { resolveRequestReasoning } from './aiRequestReasoning';
import type { AiTaskProviderBinding } from './aiTaskExecutionRoute';
import { createAiTaskStageError } from './aiTaskFailure';
import { createAiTaskMeteredControlPlane } from './aiTaskMeteredControlPlane';
import type { AiTaskMeteredState } from './aiTaskMeteredTypes';
import { executeAiTaskProviderCall } from './aiTaskProviderCall';
import type {
  AiTaskExecutionOptions,
  AiTaskProviderCallResult,
} from './aiTaskProviderCall';
import type {
  AiTaskExecutionRequestContext,
  AiTaskRequestExecutionMeta,
} from './aiTaskRequestContext';
import {
  type AiTaskRequestPreparationResult,
  prepareAiTaskRequest,
} from './aiTaskRequestPreparation';
import type { AiTaskSelection } from './aiTaskSelection';

export type AiTaskExecutionCoreResult = {
  /** 当前执行最终确认的公共请求上下文。 */
  requestContext: AiTaskResultRequestContext;
  providerCall: AiTaskProviderCallResult;
  requestUrl: string;
  requestModel: string;
  reserveContext: { usageIntentId: string; traceId: string } | null;
  activeRequestContext: ActiveRequestContext | null;
};

/**
 * Runs the request after selection and request-context construction succeed.
 */
export const executeAiTaskExecutionCore = async (input: {
  /** 当前请求在遥测与账本中的稳定键。 */
  telemetryRequestKey: string;
  /** 已归一化的统一任务输入。 */
  normalizedInput: Extract<AiTextTaskInput, object>;
  /** 已完成 Provider 选择的 Route 与运行时 Binding。 */
  selection: AiTaskSelection;
  /** 已由 TaskSpec 组装完成的通用请求信封。 */
  envelope: AiTaskExecutionRequestContext['envelope'];
  /** 请求上下文及输入 token 估算结果。 */
  requestContext: AiTaskExecutionRequestContext;
  /** 记录 token 遥测并在请求结束时封存账本的回调。 */
  executionTelemetry: {
    /** 观察没有流式增量的最终 raw result。 */
    observeRawResult: (
      result: Pick<AiTaskProviderCallResult, 'rawText' | 'reasoning'>
    ) => void;
    /** 中文：Provider 失败前是否收到正文或 reasoning 增量。 */
    getStreamOutputObserved?: () => boolean;
    /** 中文：判断是否已经观察到正文增量；仅 reasoning 时仍需观察最终 raw result。 */
    getStreamTextObserved: () => boolean;
    complete: (
      usage?: AiTaskProviderCallResult['usage'],
      provider?: AiTaskProviderCallResult['provider'],
      /** Provider 最终确认的模型，用于终态遥测和 Debug 关联。 */
      model?: string
    ) => void;
    snapshot: () => import('lib/ai/types').AiTokenTelemetrySnapshot;
    /** 中文：把 LLM 用量投影到能力无关的公共观察事件。 */
    onCapabilityUsageEvent?: AiCapabilityUsageObserver;
  };
  /** 计费控制面基础地址。 */
  reserveApiBaseUrl: string;
  /** 当前请求的作用域、任务类型和计费取消策略。 */
  requestMeta: AiTaskRequestExecutionMeta;
  /** 认证、账本、请求状态和控制面客户端。 */
  options: {
    /** 当前登录会话。 */
    authStore?: AuthSessionStore;
    /** usage reserve 的默认额度。 */
    reserveAmount?: number;
    /** usage reserve 的有效期秒数。 */
    reserveExpiresInSeconds?: number;
    /** 进程内请求状态。 */
    requestState: MutableAiRequestState;
    /** 控制面请求执行器。 */
    controlPlaneClient?: ControlPlaneRequestExecutor;
  };
  /** Provider transport 执行选项，例如流式事件回调。 */
  executionOptions: AiTaskExecutionOptions;
  /** 预留失败时记录控制面错误的回调。 */
  onReserveError: (error: ReturnType<typeof normalizeReserveError>) => void;
  /** 外层在首次异步等待前注册的请求记录。 */
  requestRecord?: AiRequestRecord;
}): Promise<AiTaskExecutionCoreResult> => {
  // Get the ledger created by the executor
  const ledger = getUsageLedgerStore().get(input.telemetryRequestKey);
  if (!ledger) {
    throw new Error(
      `Ledger not found for requestKey: ${input.telemetryRequestKey}`
    );
  }

  /** 中文：执行核心立即拆开纯数据 Route 与运行时 Binding，后续模块按职责接收其一。 */
  const selection = input.selection.route;
  const providerBinding: AiTaskProviderBinding = input.selection.binding;

  let requestPreparation: AiTaskRequestPreparationResult;
  try {
    requestPreparation = await prepareAiTaskRequest({
      selection,
      scopeKey: input.requestMeta.scopeKey,
      cancelPolicy: input.requestMeta.cancelPolicy,
      requestState: input.options.requestState,
      requestRecord: input.requestRecord,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw createAiTaskStageError('control_plane', error);
    }
    const reserveError = normalizeReserveError(error);
    input.onReserveError(reserveError);
    throw createAiTaskStageError('control_plane', reserveError);
  }

  const initialOperationState: AiTaskMeteredState = {
    reserveContext: null,
    activeRequestContext: null,
    runtimeProviderConfig: requestPreparation.runtimeProviderConfig,
    requestUrl: requestPreparation.requestUrl,
    requestModel: requestPreparation.requestModel,
  };

  let generationIntentResolution: AiGenerationIntentResolution | undefined;
  /**
   * 中文：在公共计费生命周期之前冻结 Provider + Model 的生成能力结果。
   * 必需能力不满足时只抛出配置错误，不创建 reserve/authorize。
   */
  const preflightGenerationIntent = (): void => {
    const requestedGenerationIntent = extractAiGenerationIntent({
      reasoning: resolveRequestReasoning({
        explicitReasoning: input.normalizedInput.reasoning,
        reasoningConfig: selection.reasoningConfig,
        providerId: selection.providerId,
        model: requestPreparation.requestModel,
      }),
      sampling: input.normalizedInput.sampling,
      resourcePolicy: input.normalizedInput.resourcePolicy,
      outputJsonSchema: input.normalizedInput.outputJsonSchema,
    });
    const capabilityProfile = resolveModelCapabilityProfile({
      providerId: selection.providerId,
      model: requestPreparation.requestModel,
      modelCapabilities:
        selection.reasoningConfig.modelCapabilities?.[selection.providerId],
    });
    const discoveredAtEndpoint =
      selection.reasoningConfig.modelCapabilities?.[selection.providerId]?.[
        requestPreparation.requestModel
      ]?.discoveredAtEndpoint;
    if (
      discoveredAtEndpoint &&
      discoveredAtEndpoint !==
        normalizeModelCapabilityEndpoint(
          requestPreparation.runtimeProviderConfig.baseUrl
        )
    ) {
      capabilityProfile.imageInput = { state: 'unknown' };
      capabilityProfile.reasoning = { state: 'unknown' };
    }
    const currentMessage = [...input.envelope.normalizedMessages]
      .reverse()
      .find(message => message.role === 'user');
    const hasImage =
      input.normalizedInput.inputEvidence?.some(
        item => item.kind === 'image'
      ) || !!currentMessage?.images?.length;
    if (hasImage && capabilityProfile.imageInput.state !== 'supported') {
      throw Object.assign(
        createAiGenerationCapabilityError({
          code: 'capability_unavailable',
          parameter: 'inputEvidence.image',
          message:
            'Image input capability is not available for the selected model.',
        }),
        { reason: 'image_input_unavailable' }
      );
    }
    const resolution = resolveAiGenerationIntent({
      intent: requestedGenerationIntent,
      capabilityProfile,
      requireStructuredOutput: Boolean(
        requestedGenerationIntent.outputJsonSchema
      ),
    });
    if (resolution.error) {
      throw createAiGenerationCapabilityError(resolution.error);
    }
    if (resolution.effective.resourcePolicy?.generationLimitScope === 'total') {
      const budget = resolveAiRequestContextBudget({
        messages: input.envelope.normalizedMessages,
        outputJsonSchema: resolution.effective.outputJsonSchema,
        structuredOutput:
          capabilityProfile.output.structuredOutputLevel ?? 'prompt_only',
        resourcePolicy: resolution.effective.resourcePolicy,
      });
      resolution.effective.resourcePolicy = budget.resourcePolicy;
    }
    generationIntentResolution = resolution;
  };

  const meteredControlPlane =
    selection.source === 'server'
      ? createAiTaskMeteredControlPlane({
          selection,
          providerBinding,
          question: input.normalizedInput.question,
          tokenTelemetry: input.requestContext.tokenTelemetry,
          reserveApiBaseUrl: input.reserveApiBaseUrl,
          authStore: input.options.authStore,
          reserveAmount: input.options.reserveAmount,
          reserveExpiresInSeconds: input.options.reserveExpiresInSeconds,
          requestState: input.options.requestState,
          requestRecord: requestPreparation.requestRecord,
          ledger,
          telemetryRequestKey: input.telemetryRequestKey,
          controlPlaneClient: input.options.controlPlaneClient,
          onReserveError: input.onReserveError,
        })
      : null;

  const executeProvider = async (
    /** 中文：公共 Operation 注入的取消信号和流式活动通知。 */
    context: AiCapabilityProviderContext
  ): Promise<MeteredProviderResult<AiTaskProviderCallResult>> => {
    const operationState =
      meteredControlPlane?.getState() ?? initialOperationState;
    const effectiveGenerationIntent = generationIntentResolution?.effective ?? {
      reasoning: resolveRequestReasoning({
        explicitReasoning: input.normalizedInput.reasoning,
        reasoningConfig: selection.reasoningConfig,
        providerId: selection.providerId,
        model: operationState.requestModel,
      }),
      sampling: input.normalizedInput.sampling,
      resourcePolicy: input.normalizedInput.resourcePolicy,
      outputJsonSchema: input.normalizedInput.outputJsonSchema,
    };
    let providerCall: AiTaskProviderCallResult;
    try {
      providerCall = await executeAiTaskProviderCall({
        requestKey: input.telemetryRequestKey,
        scopeKey: input.requestMeta.scopeKey,
        groupId: input.requestMeta.groupId,
        taskType: input.requestMeta.taskType,
        question: input.normalizedInput.question,
        envelope: input.envelope,
        tokenTelemetry: input.requestContext.tokenTelemetry,
        selection,
        providerBinding,
        runtimeProviderConfig: operationState.runtimeProviderConfig,
        requestUrl: operationState.requestUrl,
        requestModel: operationState.requestModel,
        reasoning: effectiveGenerationIntent.reasoning,
        sampling: effectiveGenerationIntent.sampling,
        resolvedGenerationIntent: generationIntentResolution?.effective,
        generationIntentDiagnostics: generationIntentResolution
          ? {
              omitted: [...generationIntentResolution.omitted],
              warnings: [...generationIntentResolution.warnings],
            }
          : undefined,
        reserveContext: operationState.reserveContext
          ? {
              usageIntentId: operationState.reserveContext.usageIntentId,
              traceId: operationState.reserveContext.traceId,
            }
          : null,
        activeController: requestPreparation.requestRecord.controller,
        signal: context.signal,
        onProviderActivity: context.notifyActivity,
        activeRequestContext: operationState.activeRequestContext,
        requestCancelReason: requestPreparation.requestRecord.cancelReason,
        // Provider 写 Debug 时读取最新取消原因，避免 BYOK 取消退化成 transport 错误。
        getRequestCancelReason: () =>
          requestPreparation.requestRecord.cancelReason,
        executionOptions: input.executionOptions,
      });
    } catch (error) {
      // Provider 已返回用量时优先封存原生值，否则才使用公共 telemetry 估算。
      resolveAndFreeze(
        ledger,
        readAiProviderUsageFromFailure(error),
        input.executionTelemetry.snapshot(),
        {
          requestKey: input.telemetryRequestKey,
          groupId: input.requestMeta.groupId,
        }
      );
      throw createAiTaskStageError('provider_call', error);
    }

    // Freeze ledger with resolveAndFreeze (handles provider → telemetry fallback → zero)
    if (
      !input.executionTelemetry.getStreamTextObserved() &&
      typeof providerCall.usage?.outputQuantity !== 'number'
    ) {
      input.executionTelemetry.observeRawResult(providerCall);
    }
    resolveAndFreeze(
      ledger,
      providerCall.usage,
      input.executionTelemetry.snapshot(),
      {
        requestKey: input.telemetryRequestKey,
        groupId: input.requestMeta.groupId,
      }
    );

    if (operationState.activeRequestContext) {
      if (providerCall.providerRequestId) {
        operationState.activeRequestContext.providerRequestId =
          providerCall.providerRequestId;
        operationState.activeRequestContext.providerRequestIdSource =
          'provider_native';
      } else if (!operationState.activeRequestContext.providerRequestIdSource) {
        operationState.activeRequestContext.providerRequestIdSource = 'missing';
      }
    }

    return {
      value: providerCall,
      providerRequestId: providerCall.providerRequestId,
      usage: providerCall.usage
        ? {
            /** 中文：把 LLM 领域用量转换为公共 Metered 原始字段。 */
            inputTokens: providerCall.usage.inputQuantity,
            outputTokens: providerCall.usage.outputQuantity,
            totalTokens: providerCall.usage.quantity,
          }
        : undefined,
    };
  };

  const providerResult = await executeAiCapabilityOperation({
    executionContext: {
      /** 中文：LLM 请求所属的通用 AI 能力域。 */
      domain: 'ai',
      /** 中文：LLM 当前统一生成操作。 */
      operation: 'generate_answer',
      /** 中文：本次实际执行的 Provider。 */
      providerId: selection.runtimeProvider,
      /** 中文：本次实际执行的模型。 */
      model: selection.requestModel,
      /** 中文：Server 计费或 BYOK 直连来源。 */
      source: selection.source,
      /** 中文：本次请求的稳定遥测和 Debug 关联键。 */
      requestKey: input.telemetryRequestKey,
      /** 中文：本次请求用于并发隔离的作用域。 */
      scopeKey: input.requestMeta.scopeKey,
      /** 中文：仅用于公共用量/遥测过滤的业务分组。 */
      groupId: input.requestMeta.groupId,
      /** 中文：仅用于公共用量/遥测过滤的任务类型。 */
      taskType: input.requestMeta.taskType,
      /** 中文：LLM 使用已有的公共取消/结算策略。 */
      cancelPolicy: input.requestMeta.cancelPolicy,
    },
    /** 中文：把请求管理器的取消信号接入公共 Operation，再由它派生 Provider 信号。 */
    signal: requestPreparation.requestRecord.controller.signal,
    /** 中文：LLM 等待/流式模式的阶段计时由统一公共生命周期执行。 */
    timingPolicy: input.executionOptions.timingPolicy,
    descriptor: meteredControlPlane?.descriptor,
    controlPlane: meteredControlPlane?.controlPlane,
    /** 中文：能力预检必须发生在 reserve/authorize 之前。 */
    preflight: preflightGenerationIntent,
    executeProvider,
    /** 中文：公共 Operation 的用量事件由 LLM 领域遥测投影到外部观察器。 */
    usageUnit: 'token',
    estimatedUsage: {
      unit: 'token',
      quantity:
        input.requestContext.tokenTelemetry.estimatedInputTokens +
        input.requestContext.tokenTelemetry.estimatedOutputTokens,
      inputQuantity: input.requestContext.tokenTelemetry.estimatedInputTokens,
      outputQuantity: input.requestContext.tokenTelemetry.estimatedOutputTokens,
    },
    onUsageEvent: input.executionTelemetry.onCapabilityUsageEvent,
  });

  const providerCall = providerResult.value;
  const finalState = meteredControlPlane?.getState() ?? initialOperationState;

  // Emit telemetry completed event (ledger already frozen, second freeze is idempotent)
  // Pass frozen ledger usage to guarantee renderer receives canonical value
  const frozenUsage = ledger.getSettlePayload();
  input.executionTelemetry.complete(
    frozenUsage,
    providerCall.provider,
    providerCall.model ?? finalState.requestModel
  );
  preloadLogger.info('[ai] token telemetry resolved', {
    providerId: selection.providerId,
    runtimeProvider: selection.runtimeProvider,
    estimatedInputTokens:
      input.requestContext.tokenTelemetry.estimatedInputTokens,
    estimatedOutputTokens:
      input.requestContext.tokenTelemetry.estimatedOutputTokens,
    usage: providerCall.usage,
  });

  return {
    requestContext: {
      requestKey: input.telemetryRequestKey,
      ...(input.requestMeta.taskType
        ? { taskType: input.requestMeta.taskType }
        : {}),
      ...(input.requestMeta.scopeKey
        ? { scopeKey: input.requestMeta.scopeKey }
        : {}),
      ...(input.requestMeta.groupId
        ? { groupId: input.requestMeta.groupId }
        : {}),
      providerId: selection.providerId,
      provider: providerCall.provider,
      model: providerCall.model ?? finalState.requestModel,
      source: selection.source,
      ...(finalState.reserveContext?.traceId
        ? {
            traceId: finalState.reserveContext.traceId,
          }
        : {}),
      ...(providerCall.providerRequestId
        ? { providerRequestId: providerCall.providerRequestId }
        : {}),
    },
    providerCall,
    requestUrl: finalState.requestUrl,
    requestModel: finalState.requestModel,
    reserveContext: finalState.reserveContext
      ? {
          usageIntentId: finalState.reserveContext.usageIntentId,
          traceId: finalState.reserveContext.traceId,
        }
      : null,
    activeRequestContext: finalState.activeRequestContext,
  };
};
