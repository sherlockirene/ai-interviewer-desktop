// 构造统一请求信封和 AI 请求的预估 telemetry。
import type {
  AiTextTaskInput,
  AiQuestionInput,
  AiRequestCancelPolicy,
  AiTaskType,
} from 'lib/ai/types';
import { createEstimatedAiTokenTelemetry } from 'lib/ai/aiTokenTelemetry';
import { createAiRequestEnvelope } from 'lib/ai/aiRequestEnvelope';
import { resolveAiRequestSystemPrompt } from 'lib/ai/aiRequestEnvelopeSystemPrompt';
import { resolveEstimatedOutputTokens } from './aiServerPricingCapabilities';
import type { AiTaskExecutionRoute } from './aiTaskExecutionRoute';
import type { AiTokenTelemetryUpdate } from './aiTokenTelemetryStore';

export type AiTaskRequestExecutionMeta = {
  /** 当前任务用于取消和状态隔离的作用域。 */
  scopeKey?: string;
  /** 当前任务的 telemetry 分组。 */
  groupId?: string;
  /** 同一作用域新请求的取消策略。 */
  cancelPolicy?: AiRequestCancelPolicy;
  /** 当前业务任务类型。 */
  taskType?: AiTaskType;
};

/** Preload 组装阶段的请求上下文，与对外返回的 AiTaskRequestContext 分开。 */
export type AiTaskExecutionRequestContext = {
  /** 任务最终采用的系统指令。 */
  systemPrompt: string;
  /** 跨 Provider 传递的规范请求信封。 */
  envelope: ReturnType<typeof createAiRequestEnvelope>;
  /** 当前请求的预估 token telemetry。 */
  tokenTelemetry: ReturnType<typeof createEstimatedAiTokenTelemetry>;
};

/**
 * 将 renderer/preload 输入归一化为统一结构。
 */
export const normalizeAiTaskInput = (
  input: AiTextTaskInput
): AiQuestionInput => {
  if (typeof input === 'string') {
    return { question: input };
  }
  return input;
};

/**
 * 从统一输入读取路由和并发元数据。
 */
export const resolveRequestExecutionMeta = (
  input: AiQuestionInput
): AiTaskRequestExecutionMeta => ({
  scopeKey: input.requestMeta?.scopeKey,
  groupId: input.requestMeta?.groupId,
  cancelPolicy: input.requestMeta?.cancelPolicy,
  taskType: input.requestMeta?.taskType,
});

/**
 * 为一次执行构造请求信封和预估 token telemetry。
 */
export const buildAiTaskRequestContext = (input: {
  /** 已归一化的任务输入。 */
  normalizedInput: AiQuestionInput;
  /** 已解析的 Provider、模型和计费选择。 */
  selection: AiTaskExecutionRoute;
  /** telemetry 使用的稳定请求键。 */
  telemetryRequestKey: string;
  /** token telemetry 变化回调。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
}): AiTaskExecutionRequestContext => {
  const systemPrompt = resolveAiRequestSystemPrompt({
    requestSystemPrompt: input.normalizedInput.systemPrompt,
    // 任务规格已经负责提供任务级 systemPrompt；未提供时不再偷偷切入问答默认格式。
    defaultSystemPrompt: '',
  });
  const envelope = createAiRequestEnvelope({
    input: input.normalizedInput,
    systemPrompt,
    messagesOverride: input.normalizedInput.messages,
  });
  const tokenTelemetry = createEstimatedAiTokenTelemetry({
    renderedPrompt: envelope.renderedPrompt,
    model: input.selection.requestModel,
    providerSource: input.selection.source,
    estimatedOutputTokens: resolveEstimatedOutputTokens(
      input.selection.requestModel,
      input.selection.serverReservePolicies?.[
        input.selection.providerId
      ]
    ),
  });
  input.onTokenTelemetryChange?.({
    requestKey: input.telemetryRequestKey,
    scopeKey: input.normalizedInput.requestMeta?.scopeKey,
    groupId: input.normalizedInput.requestMeta?.groupId,
    taskType: input.normalizedInput.requestMeta?.taskType,
    lifecycle: 'active',
    snapshot: tokenTelemetry,
  });

  return {
    systemPrompt,
    envelope,
    tokenTelemetry,
  };
};
