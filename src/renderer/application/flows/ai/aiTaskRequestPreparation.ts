import { createAiRequestEnvelope } from 'lib/ai/aiRequestEnvelope';
import { normalizeAiTaskRequestContext } from 'lib/ai/aiTaskFailure';
import {
  aiContextBudgetTools,
  resolveAiRequestContextBudget,
} from 'lib/ai/context/aiContextBudget';
import { AiContextBudgetError } from 'lib/ai/context/aiContextBudgetError';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type {
  AiQuestionInput,
  AiRequestResourcePolicy,
  AiTaskRequestContext,
} from 'lib/ai/types';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AiTaskExecutionDeps } from './aiRequestFlowTypes';
import { type AiTaskLifecycle, createAiTaskLifecycle } from './aiTaskLifecycle';

/** 中文：从已组装请求读取任务级作用域元数据。 */
export const readPreparedRequestMeta = (
  /** 中文：TaskSpec 已组装的请求，具体任务字段在公共层保持不透明。 */
  preparedInput: unknown
): AiQuestionInput['requestMeta'] | undefined => {
  if (typeof preparedInput !== 'object' || preparedInput === null) {
    return undefined;
  }
  const requestMeta = (preparedInput as { requestMeta?: unknown }).requestMeta;
  return typeof requestMeta === 'object' && requestMeta !== null
    ? (requestMeta as AiQuestionInput['requestMeta'])
    : undefined;
};

/** 中文：从 Provider 原始结果或错误中读取真实请求上下文。 */
const readTaskRequestContext = (
  /** 中文：Provider 结果或携带上下文的公共错误。 */
  value: unknown
): Partial<AiTaskRequestContext> | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  return normalizeAiTaskRequestContext(
    (value as { requestContext?: unknown }).requestContext
  );
};

/** 中文：从未组装的任务输入创建准备失败也可复用的公共生命周期。 */
export const createAiTaskLifecycleForUnpreparedInput = (input: {
  /** 中文：当前任务的稳定 TaskSpec 类型。 */
  spec: Pick<AiTaskSpec<unknown, unknown, unknown, unknown>, 'taskType'>;
  /** 中文：当前请求共享的编号、会话和取消依赖。 */
  deps: AiTaskExecutionDeps;
  /** 中文：仍可读取 requestMeta 的原始任务输入；未知时保持缺省。 */
  rawInput?: unknown;
}): AiTaskLifecycle => {
  const requestMeta = readPreparedRequestMeta(input.rawInput);
  return createAiTaskLifecycle({
    taskType: input.spec.taskType,
    requestId: input.deps.requestId,
    scopeKey: requestMeta?.scopeKey,
    cancelPolicy: requestMeta?.cancelPolicy,
    isRequestActive: input.deps.isRequestActive,
    getCancelReason: input.deps.getRequestCancelReason,
  });
};

/** 中文：合并任务身份、请求元数据和 Provider 已确认的上下文。 */
export const buildAiTaskRequestContext = <TPreparedInput>(input: {
  /** 中文：当前任务的稳定 TaskSpec 类型。 */
  spec: Pick<AiTaskSpec<unknown, TPreparedInput, unknown, unknown>, 'taskType'>;
  /** 中文：TaskSpec 组装出的请求，用于读取真实作用域元数据。 */
  preparedInput?: TPreparedInput;
  /** 中文：当前请求生命周期，用于补齐作用域。 */
  lifecycle?: AiTaskLifecycle;
  /** 中文：Provider 返回或错误携带的真实上下文。 */
  source?: unknown;
}): Partial<AiTaskRequestContext> | undefined => {
  const source = readTaskRequestContext(input.source);
  const requestMeta = input.preparedInput
    ? readPreparedRequestMeta(input.preparedInput)
    : undefined;
  const scopeKey =
    source?.scopeKey ?? requestMeta?.scopeKey ?? input.lifecycle?.scopeKey;
  const groupId = source?.groupId ?? requestMeta?.groupId;
  const context: Partial<AiTaskRequestContext> = {
    ...(source ?? {}),
    taskType: input.spec.taskType,
    ...(scopeKey ? { scopeKey } : {}),
    ...(groupId ? { groupId } : {}),
  };
  return Object.keys(context).length > 0 ? context : undefined;
};

/** 中文：为已组装请求创建等待和流式任务共用的生命周期。 */
export const createAiTaskLifecycleFromPreparedInput = <TPreparedInput>(input: {
  /** 中文：当前 TaskSpec 的稳定任务类型。 */
  spec: AiTaskSpec<unknown, TPreparedInput, unknown, unknown>;
  /** 中文：当前任务共享的请求依赖和取消来源。 */
  deps: AiTaskExecutionDeps;
  /** 中文：当前 TaskSpec 已完成的请求组装结果。 */
  preparedInput: TPreparedInput;
}): AiTaskLifecycle =>
  createAiTaskLifecycleForUnpreparedInput({
    spec: input.spec,
    deps: input.deps,
    rawInput: input.preparedInput,
  });

/** 中文：按公共上下文预算策略选择输入，再调用 TaskSpec 组装请求。 */
export const prepareAiTaskRequest = <
  TTaskInput,
  TPreparedInput,
  TRawResult,
  TResult,
>(input: {
  /** 中文：当前任务的 Prompt、Schema 和结果解释规格。 */
  spec: AiTaskSpec<TTaskInput, TPreparedInput, TRawResult, TResult>;
  /** 中文：当前任务的业务输入。 */
  input: TTaskInput;
  /** 中文：当前任务的上下文预算策略。 */
  resourcePolicy?: AiRequestResourcePolicy;
  /** 中文：准备前已冻结的模型能力和选择，避免异步准备中重新读取设置。 */
  selectionSnapshot?: import('lib/ai/types').AiRequestSelectionSnapshot;
}): TPreparedInput => {
  const inputBudgetTokens = input.resourcePolicy?.inputBudgetTokens;
  /** 中文：核心输入检查与重选共用预算错误诊断，不能在业务层另估算。 */
  const selectInput = (budgetTokens: number): TTaskInput => {
    try {
      return (
        input.spec.contextPolicy?.selectInput(input.input, {
          inputBudgetTokens: budgetTokens,
          tools: aiContextBudgetTools,
        }) ?? input.input
      );
    } catch (error) {
      if (!(error instanceof AiContextBudgetError)) throw error;
      throw new AiContextBudgetError(error.requiredTokens, error.budgetTokens, {
        ...input.resourcePolicy,
        inputBudgetTokens: budgetTokens,
      });
    }
  };
  const selectedInput =
    input.spec.contextPolicy && inputBudgetTokens !== undefined
      ? selectInput(inputBudgetTokens)
      : input.input;
  let prepared = input.spec.composeRequest(selectedInput);
  if (input.resourcePolicy?.generationLimitScope !== 'total') return prepared;
  const binding = input.selectionSnapshot?.binding;
  const structuredOutput = binding
    ? (resolveModelCapabilityProfile({
        providerId: binding.providerId,
        model: binding.modelId ?? '',
        modelCapabilities: input.selectionSnapshot?.modelCapability
          ? { [binding.modelId ?? '']: input.selectionSnapshot.modelCapability }
          : {},
      }).output.structuredOutputLevel ?? 'prompt_only')
    : 'prompt_only';
  /** 中文：复用正式 Envelope 与 Schema 组装，不能另写业务正文计数路径。 */
  const verify = (value: TPreparedInput): TPreparedInput => {
    if (!value || typeof value !== 'object' || !('question' in value))
      return value;
    const request = value as AiQuestionInput;
    const envelope = createAiRequestEnvelope({
      input: request,
      systemPrompt: request.systemPrompt ?? '',
      messagesOverride: request.messages,
    });
    const budget = resolveAiRequestContextBudget({
      messages: envelope.normalizedMessages,
      outputJsonSchema: request.outputJsonSchema,
      structuredOutput,
      resourcePolicy: input.resourcePolicy as AiRequestResourcePolicy,
    });
    return {
      ...request,
      resourcePolicy: budget.resourcePolicy,
      ...(input.selectionSnapshot
        ? { selectionSnapshot: input.selectionSnapshot }
        : {}),
    } as TPreparedInput;
  };
  try {
    return verify(prepared);
  } catch (error) {
    if (!(error instanceof AiContextBudgetError) || !input.spec.contextPolicy)
      throw error;
    // 仅重新选择一次可选内容，核心输入仍由最终核验明确拒绝，绝不截断。
    const reducedBudget = Math.max(
      0,
      (inputBudgetTokens ?? error.budgetTokens) -
        (error.requiredTokens - error.budgetTokens)
    );
    prepared = input.spec.composeRequest(selectInput(reducedBudget));
    return verify(prepared);
  }
};
