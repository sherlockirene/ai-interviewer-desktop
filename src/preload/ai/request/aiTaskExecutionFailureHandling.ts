import { readAiProviderUsageFromFailure } from 'lib/ai/aiTaskFailure';
// Centralizes stage-aware failure handling for AI task execution.
import { encodeAiSelectionBridgeError } from 'shared/ai/aiSelectionBridgeError';

import { getUsageLedgerStore } from '../usage/UsageLedgerStore';
import { resolveAndFreeze } from '../usage/ledgerFreeze';
import type { AiRequestRecord } from './aiRequestManager';
import { unwrapAiTaskStageError } from './aiTaskFailure';
import { finalizeAiTaskFailure } from './aiTaskFinalize';
import type { AiTaskRequestExecutionMeta } from './aiTaskRequestContext';
import type { AiTaskSelection } from './aiTaskSelection';
import { logPipelinePhase } from './aiTaskSelection';

/**
 * Normalizes failure cleanup after the execution core returns or throws.
 */
export const handleAiTaskExecutionFailure = async (input: {
  /** 原始执行错误或带阶段信息的包装错误。 */
  error: unknown;
  /** 已完成的任务选择；选择失败时为空。 */
  selection: AiTaskSelection | null;
  /** 本次请求稳定的遥测账本键。 */
  telemetryRequestKey?: string;
  /** 本次调用专属的请求记录；失败处理不能重新按 scope 查当前请求。 */
  requestRecord: AiRequestRecord | null;
  /** 当前任务的作用域、任务类型和取消策略。 */
  requestMeta: AiTaskRequestExecutionMeta;
  /** 失败时已解析出的 Provider 请求地址。 */
  requestUrl: string;
  /** 失败时已解析出的 Provider 模型。 */
  requestModel: string;
  /** 已创建的 Server 用量预留上下文。 */
  reserveContext: { usageIntentId: string; traceId: string } | null;
  /** 失败前最后一次 token 遥测快照。 */
  finalTelemetrySnapshot?: import('lib/ai/types').AiTokenTelemetrySnapshot;
}): Promise<never> => {
  const stageFailure = unwrapAiTaskStageError(input.error);
  if (!input.selection) {
    const failurePhase = stageFailure.phase ?? 'selection';
    logPipelinePhase('request_failed_before_selection_complete', {
      failurePhase,
    });
    throw encodeAiSelectionBridgeError(stageFailure.cause);
  }

  // Pre-freeze the ledger from telemetry before mapping the task failure.
  // Use telemetryRequestKey (the actual ledger key) rather than scopeKey.
  // Freeze is idempotent, so no need to check isFrozen() first.
  const requestKey = input.telemetryRequestKey ?? input.requestMeta.scopeKey;
  if (requestKey) {
    const ledger = getUsageLedgerStore().get(requestKey);
    if (ledger) {
      resolveAndFreeze(
        ledger,
        readAiProviderUsageFromFailure(stageFailure.cause),
        input.finalTelemetrySnapshot ?? null,
        {
          requestKey,
          groupId: input.requestMeta.groupId,
        }
      );
    }
  }

  return finalizeAiTaskFailure({
    selection: input.selection.route,
    providerBinding: input.selection.binding,
    activeRequestContext: input.requestRecord?.requestContext ?? null,
    error: stageFailure.cause,
    failurePhase: stageFailure.phase,
    requestUrl: input.requestUrl,
    requestModel: input.requestModel,
    requestContext: {
      ...(input.telemetryRequestKey
        ? { requestKey: input.telemetryRequestKey }
        : {}),
      ...(input.requestMeta.taskType
        ? { taskType: input.requestMeta.taskType }
        : {}),
      ...(input.requestMeta.scopeKey
        ? { scopeKey: input.requestMeta.scopeKey }
        : {}),
      ...(input.requestMeta.groupId
        ? { groupId: input.requestMeta.groupId }
        : {}),
      providerId: input.selection.route.providerId,
      ...(input.requestModel ? { model: input.requestModel } : {}),
      source: input.selection.route.source,
      ...(input.reserveContext?.traceId
        ? { traceId: input.reserveContext.traceId }
        : {}),
      ...(input.requestRecord?.requestContext?.providerRequestId
        ? {
            providerRequestId:
              input.requestRecord.requestContext.providerRequestId,
          }
        : {}),
    },
    reserveContext: input.reserveContext,
    ...(input.requestRecord?.cancelReason
      ? { requestCancelReason: input.requestRecord.cancelReason }
      : {}),
  });
};
