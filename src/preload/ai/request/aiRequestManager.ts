// aiRequestManager centralizes scoped AI request registration and cancellation.

import type { AiCancelReason, AiRequestCancelPolicy } from 'lib/ai/types';

import type { ActiveRequestContext } from './aiRequestContext';

/**
 * 一次 AI 请求的生命周期记录；同一作用域的新请求不能改变旧记录的归属。
 */
export type AiRequestRecord = {
  /** 当前请求用于外部取消和替换查找的作用域。 */
  scopeKey?: string;
  /** 当前请求专属的中止控制器。 */
  controller: AbortController;
  /** 当前请求专属的 Server 计费和生命周期上下文。 */
  requestContext: ActiveRequestContext | null;
  /** 在计费上下文创建前收到的取消原因，需要传递给后续上下文。 */
  cancelReason?: AiCancelReason;
};

export type MutableAiRequestState = {
  /** 以作用域查找当前请求；请求结束后的内部操作不能只依赖此表。 */
  requestsByScope?: Record<string, AiRequestRecord>;
  /** 没有显式作用域时，公共取消动作使用的最近请求作用域。 */
  latestScopeKey?: string | null;
};

const DEFAULT_REQUEST_SCOPE_KEY = 'interactive:default';

export const resolveAiTaskScopeKey = (
  /** 外部传入的请求作用域；空值统一归入默认作用域。 */
  scopeKey?: string | null
): string => {
  const normalized = scopeKey?.trim();
  return normalized && normalized.length > 0
    ? normalized
    : DEFAULT_REQUEST_SCOPE_KEY;
};

const ensureRequestScopeMap = (
  requestState: MutableAiRequestState
): NonNullable<MutableAiRequestState['requestsByScope']> => {
  if (!requestState.requestsByScope) {
    requestState.requestsByScope = {};
  }
  return requestState.requestsByScope;
};

export const createAiRequestManager = (
  initialState: MutableAiRequestState = {
    requestsByScope: {},
    latestScopeKey: null,
  }
) => {
  const requestState = initialState;

  return {
    getMutableState: () => requestState,
    getLatestScopeKey: () => requestState.latestScopeKey ?? null,
    getRequest: (
      /** 要读取的请求作用域；空值使用默认作用域。 */
      scopeKey?: string | null
    ) => {
      const requestsByScope = ensureRequestScopeMap(requestState);
      return requestsByScope[resolveAiTaskScopeKey(scopeKey)];
    },
    prepareRequest: (options?: {
      /** 本次请求用于取消和 supersede 隔离的作用域。 */
      scopeKey?: string | null;
      /** 同一作用域已有请求时的取消策略。 */
      cancelPolicy?: AiRequestCancelPolicy;
    }) => {
      const scopeKey = resolveAiTaskScopeKey(options?.scopeKey);
      const cancelPolicy = options?.cancelPolicy ?? 'supersede';
      const requestsByScope = ensureRequestScopeMap(requestState);
      const previous = requestsByScope[scopeKey];

      if (cancelPolicy === 'supersede' && previous && !previous.cancelReason) {
        previous.cancelReason = 'superseded';
        if (previous.requestContext) {
          previous.requestContext.cancelReason = 'superseded';
        }
      }
      if (cancelPolicy === 'supersede') {
        previous?.controller.abort();
      }

      const controller = new AbortController();
      const requestRecord: AiRequestRecord = {
        scopeKey,
        controller,
        requestContext: null,
      };
      requestsByScope[scopeKey] = requestRecord;
      requestState.latestScopeKey = scopeKey;
      return requestRecord;
    },
    setRequestContext: (input: {
      /** 要绑定上下文的请求记录，不能替换成当前 scope 的其他记录。 */
      requestRecord: AiRequestRecord;
      requestContext: ActiveRequestContext | null;
    }) => {
      const requestRecord = input.requestRecord;
      requestRecord.requestContext = input.requestContext;
      if (
        input.requestContext &&
        requestRecord.cancelReason &&
        !input.requestContext.cancelReason
      ) {
        input.requestContext.cancelReason = requestRecord.cancelReason;
      }
      const scopeKey = requestRecord.scopeKey;
      if (!scopeKey) {
        return;
      }
      const requestsByScope = ensureRequestScopeMap(requestState);
      if (requestsByScope[scopeKey] === requestRecord) {
        requestState.latestScopeKey = scopeKey;
      }
    },
    cancelRequest: (input?: {
      /** 要取消的精确作用域；未提供时使用最近请求。 */
      scopeKey?: string | null;
      /** 取消来源，供 Provider、计费和失败收口使用。 */
      reason?: AiCancelReason;
    }) => {
      const nextScopeKey = input?.scopeKey ?? requestState.latestScopeKey;
      if (!nextScopeKey) {
        return;
      }
      const scopeKey = resolveAiTaskScopeKey(nextScopeKey);
      const requestsByScope = ensureRequestScopeMap(requestState);
      const scopedRequest = requestsByScope[scopeKey];
      if (scopedRequest) {
        scopedRequest.cancelReason = input?.reason ?? 'user_interrupt';
      }
      if (scopedRequest?.requestContext) {
        scopedRequest.requestContext.cancelReason =
          input?.reason ?? 'user_interrupt';
      }
      scopedRequest?.controller.abort();
      if (requestState.latestScopeKey === scopeKey) {
        requestState.latestScopeKey = null;
      }
    },
    clearRequestContext: (
      /** 要清理的本次调用记录；旧调用不能清理新调用。 */
      requestRecord?: AiRequestRecord | null
    ) => {
      if (!requestRecord?.scopeKey) {
        return;
      }
      const requestsByScope = ensureRequestScopeMap(requestState);
      if (requestsByScope[requestRecord.scopeKey] === requestRecord) {
        requestRecord.requestContext = null;
      }
    },
    releaseRequest: (
      /** 终态后的本次调用记录；只有当前对象仍占用 scope 才允许删除。 */
      requestRecord?: AiRequestRecord | null
    ) => {
      if (!requestRecord?.scopeKey) {
        return;
      }
      const requestsByScope = ensureRequestScopeMap(requestState);
      if (requestsByScope[requestRecord.scopeKey] !== requestRecord) {
        return;
      }
      requestRecord.requestContext = null;
      delete requestsByScope[requestRecord.scopeKey];
      if (requestState.latestScopeKey === requestRecord.scopeKey) {
        requestState.latestScopeKey = null;
      }
    },
  };
};
