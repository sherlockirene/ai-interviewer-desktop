// 统一序列化 AI 任务错误，避免 Error 非枚举字段在 Debug JSON 中丢失。

import { normalizeAiTaskRequestContext } from 'lib/ai/aiTaskFailure';
import {
  type AiContextBudgetDiagnostics,
  readAiContextBudgetDiagnostics,
} from 'lib/ai/context/aiContextBudgetDiagnostics';
import type {
  AiRequestCancelReason,
  AiTaskDeliveryFailurePhase,
  AiTaskFailurePhase,
  AiTaskRequestContext,
  AiTimeoutPhase,
} from 'lib/ai/types';

/** 写入 AI 请求 Debug 文件的稳定错误摘要。 */
export type AiTaskDebugError = {
  /** 中文：预算失败的白名单数值摘要，不包含正文或凭据。 */
  budgetDiagnostics?: AiContextBudgetDiagnostics;
  /** JavaScript 错误类型名。 */
  name: string;
  /** 可供开发者定位失败的错误消息。 */
  message: string;
  /** 原请求链路提供的稳定错误码。 */
  code?: string;
  /** 原请求链路提供的细分失败原因。 */
  reason?: string;
  /** Provider 选择等既有内部阶段。 */
  phase?: string;
  /** 统一任务链确认的失败阶段。 */
  aiTaskPhase?: AiTaskFailurePhase;
  /** 业务结果交付确认的失败阶段。 */
  aiTaskDeliveryPhase?: AiTaskDeliveryFailurePhase;
  /** 是否由公共超时包装器生成的错误。 */
  __aiTimeout?: true;
  /** 当前请求的取消来源。 */
  cancelReason?: AiRequestCancelReason;
  /** 公共超时发生的阶段。 */
  timeoutPhase?: AiTimeoutPhase;
  /** 本次请求配置的超时时间，单位为毫秒。 */
  timeoutMs?: number;
  /** 本次请求实际经过的时间，单位为毫秒。 */
  elapsedMs?: number;
  /** 请求失败后仍用于 Debug 关联的公共请求上下文。 */
  requestContext?: Partial<AiTaskRequestContext>;
};

const isAiTaskFailurePhase = (
  /** 待判断的任务阶段值。 */ value: unknown
): value is AiTaskFailurePhase =>
  value === 'provider_transport' ||
  value === 'task_schema' ||
  value === 'task_interpret';

const isAiTaskDeliveryFailurePhase = (
  /** 待判断的业务结果交付失败阶段。 */
  value: unknown
): value is AiTaskDeliveryFailurePhase =>
  value === 'persistence' || value === 'handler';

const isAiRequestCancelReason = (
  /** 待判断的请求取消来源。 */
  value: unknown
): value is AiRequestCancelReason =>
  value === 'user_interrupt' || value === 'timeout' || value === 'superseded';

const isAiTimeoutPhase = (
  /** 待判断的公共超时阶段。 */
  value: unknown
): value is AiTimeoutPhase =>
  value === 'total' ||
  value === 'first_token' ||
  value === 'idle' ||
  value === 'hard_deadline';

/** 将任意抛出值转换为可稳定 JSON 序列化的任务错误。 */
export const toAiTaskDebugError = (
  /** Provider、Schema 或业务解释阶段抛出的原始值。 */ error: unknown
): AiTaskDebugError => {
  const record =
    error && typeof error === 'object'
      ? (error as Record<string, unknown>)
      : undefined;
  const debugError: AiTaskDebugError = {
    name:
      error instanceof Error
        ? error.name
        : typeof record?.name === 'string'
          ? record.name
          : 'Error',
    message:
      error instanceof Error
        ? error.message
        : typeof record?.message === 'string'
          ? record.message
          : typeof record?.code === 'string'
            ? record.code
            : String(error),
  };

  if (typeof record?.code === 'string') debugError.code = record.code;
  if (record?.code === 'ai_context_budget_exceeded') {
    const budgetDiagnostics = readAiContextBudgetDiagnostics(error);
    if (budgetDiagnostics) debugError.budgetDiagnostics = budgetDiagnostics;
  }
  if (typeof record?.reason === 'string') debugError.reason = record.reason;
  if (typeof record?.phase === 'string') debugError.phase = record.phase;
  if (record?.__aiTimeout === true) debugError.__aiTimeout = true;
  if (isAiRequestCancelReason(record?.cancelReason)) {
    debugError.cancelReason = record.cancelReason;
  }
  if (isAiTimeoutPhase(record?.timeoutPhase)) {
    debugError.timeoutPhase = record.timeoutPhase;
  }
  if (
    typeof record?.timeoutMs === 'number' &&
    Number.isFinite(record.timeoutMs)
  ) {
    debugError.timeoutMs = record.timeoutMs;
  }
  if (
    typeof record?.elapsedMs === 'number' &&
    Number.isFinite(record.elapsedMs)
  ) {
    debugError.elapsedMs = record.elapsedMs;
  }
  if (isAiTaskFailurePhase(record?.aiTaskPhase)) {
    debugError.aiTaskPhase = record.aiTaskPhase;
  }
  if (isAiTaskDeliveryFailurePhase(record?.aiTaskDeliveryPhase)) {
    debugError.aiTaskDeliveryPhase = record.aiTaskDeliveryPhase;
  }
  const requestContext = normalizeAiTaskRequestContext(record?.requestContext);
  if (requestContext) {
    debugError.requestContext = requestContext;
  }
  return debugError;
};
