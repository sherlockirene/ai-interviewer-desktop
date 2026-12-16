import type { AiRequestCancelPolicy } from 'lib/ai/types';

import {
  type AiRequestRecord,
  type MutableAiRequestState,
  createAiRequestManager,
  resolveAiTaskScopeKey,
} from './aiRequestManager';
import type { AiTaskExecutionRoute } from './aiTaskExecutionRoute';

/** 中文：请求准备阶段真正需要的冻结 Route 字段。 */
type AiTaskRequestRoute = Pick<
  AiTaskExecutionRoute,
  'runtimeProviderConfig' | 'requestUrl' | 'requestModel'
>;

export type AiTaskRequestPreparationInput = {
  /** 中文：已完成 Provider、模型和计费模式选择的 Route。 */
  selection: AiTaskRequestRoute;
  /** 本次请求用于取消和上下文隔离的作用域。 */
  scopeKey?: string | null;
  /** 同一作用域已有请求时的取消策略。 */
  cancelPolicy?: AiRequestCancelPolicy;
  /** 进程内共享的请求取消状态。 */
  requestState: MutableAiRequestState;
  /** 中文：外层已注册的本次请求记录；缺省时由本模块创建。 */
  requestRecord?: AiRequestRecord;
};

export type AiTaskRequestPreparationResult = {
  /** 中文：Provider 运行时配置，由冻结 Route 提供。 */
  runtimeProviderConfig: AiTaskExecutionRoute['runtimeProviderConfig'];
  /** 中文：Provider 请求地址。 */
  requestUrl: string;
  /** 中文：Provider 实际请求模型。 */
  requestModel: string;
  /** 中文：本次请求专属记录，供取消、失败和清理保持所有权。 */
  requestRecord: AiRequestRecord;
};

/**
 * 中文：只准备请求记录和 Provider 运行信息；Server 计费随后由公共能力执行器负责。
 */
export const prepareAiTaskRequest = async (
  /** 中文：请求准备所需的冻结 Route、作用域和请求所有权。 */
  input: AiTaskRequestPreparationInput
): Promise<AiTaskRequestPreparationResult> => {
  const scopeKey = resolveAiTaskScopeKey(input.scopeKey);
  const requestManager = createAiRequestManager(input.requestState);
  const requestRecord =
    input.requestRecord ??
    requestManager.prepareRequest({
      scopeKey,
      cancelPolicy: input.cancelPolicy,
    });

  requestManager.setRequestContext({
    requestRecord,
    requestContext: null,
  });

  if (requestRecord.controller.signal.aborted) {
    const abortError = new Error('AI request was cancelled');
    abortError.name = 'AbortError';
    throw abortError;
  }

  return {
    runtimeProviderConfig: input.selection.runtimeProviderConfig,
    requestUrl: input.selection.requestUrl,
    requestModel: input.selection.requestModel,
    requestRecord,
  };
};
