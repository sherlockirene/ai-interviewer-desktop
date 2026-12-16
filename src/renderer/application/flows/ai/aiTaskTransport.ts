// AI 传输边界只负责把设置快照转换成公共生命周期策略。

import type {
  AiProviderTransportResult,
  AiRequestTimingPolicy,
  AiTaskExecutionMode,
  AiTaskStreamError,
  AiTaskStreamEvent,
  AiTaskStreamSession,
  AiTextTaskInput,
} from 'lib/ai/types';
import type { AiTaskRequestOptions } from 'renderer/facade/domain/InterviewFacade';
import type { AppError } from 'shared/appError';
import { createAiCancellationError } from './aiRequestErrors';
import type { AiTaskExecutionDeps } from './aiRequestFlowTypes';
import { registerAiTaskStreamCancellation } from './aiTaskCancellationRegistry';

/** 中文：等待型传输的公共参数；真正的计时由公共 Operation 执行。 */
export type ExecuteAiTransportWaitInput = {
  /** 当前 AI 流程依赖。 */
  deps: AiTaskExecutionDeps;
  /** 当前任务已经组装完成的输入。 */
  input: AiTextTaskInput;
};

/** 中文：流式传输的公共参数；真正的计时由公共 Operation 执行。 */
export type AiTransportStreamInput = {
  /** 当前 AI 流程依赖。 */
  deps: AiTaskExecutionDeps;
  /** 当前任务已经组装完成的输入。 */
  input: AiTextTaskInput;
  /** 接收原始文本增量和生命周期事件。 */
  onEvent: (event: AiTaskStreamEvent) => void;
};

/** 公共 Operation 超时前观察到的原始文本快照。 */
type AiStreamObservation = {
  /** 已收到的文本增量。 */
  accumulatedContent: string;
  /** 已收到的 reasoning，兼容累计值和增量值。 */
  reasoning: string;
};

/** 创建一次请求独立的流观察状态，避免不同任务之间共享文本。 */
const createAiStreamObservation = (): AiStreamObservation => ({
  accumulatedContent: '',
  reasoning: '',
});

/** 记录公共 transport 事件中的安全文本信息，不解析任何任务字段。 */
const observeAiStreamEvent = (
  /** 当前请求的累计流状态。 */
  observation: AiStreamObservation,
  /** Provider transport 发出的原始生命周期事件。 */
  event: AiTaskStreamEvent
): void => {
  if (event.type !== 'text-delta') {
    return;
  }
  observation.accumulatedContent += event.delta.text;
  if (event.delta.reasoning) {
    observation.reasoning = event.delta.reasoning.startsWith(
      observation.reasoning
    )
      ? event.delta.reasoning
      : observation.reasoning + event.delta.reasoning;
  }
};

/** 将已经观察到的原始增量转换为可跨层传递的安全 Debug 片段。 */
const buildAiStreamDebug = (
  /** 当前请求的累计流状态。 */
  observation: AiStreamObservation
): Record<string, unknown> => ({
  accumulatedContent: observation.accumulatedContent,
  ...(observation.reasoning ? { reasoning: observation.reasoning } : {}),
  completion: { done: false },
});

/** 给没有自身流快照的取消错误补充公共执行器已观察到的安全内容。 */
const attachAiStreamDebug = (
  /** Provider 或请求管理器返回的原始错误。 */
  error: AiTaskStreamError,
  /** 当前请求已经观察到的原始流状态。 */
  observation: AiStreamObservation
): AiTaskStreamError => {
  if (!observation.accumulatedContent && !observation.reasoning) {
    return error;
  }
  if (!error || typeof error !== 'object') {
    return error;
  }
  const errorRecord = error as Record<string, unknown>;
  if (errorRecord.streamDebug !== undefined) {
    return error;
  }
  return {
    ...errorRecord,
    streamDebug: buildAiStreamDebug(observation),
  } as AiTaskStreamError;
};

/** 将设置层的超时值归一化为公共生命周期可接受的正数。 */
const normalizeOptionalTimeout = (
  /** 中文：可选的超时时间，单位为毫秒。 */
  value: number | undefined
): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;

/**
 * 在请求启动前冻结一次能力无关的阶段计时策略。
 * Renderer 只读取配置并传递策略，不再创建或维护第二套定时器。
 */
export const createAiRequestTimingPolicy = (
  /** 中文：读取设置快照的请求依赖。 */
  deps: Pick<
    AiTaskExecutionDeps,
    | 'getAiRequestTimeoutMs'
    | 'getAiRequestFirstTokenTimeoutMs'
    | 'getAiRequestIdleTimeoutMs'
    | 'getAiRequestHardDeadlineMs'
  >,
  /** 中文：本次请求使用等待还是流式 transport。 */
  mode: AiTaskExecutionMode
): AiRequestTimingPolicy => {
  const totalTimeoutMs = normalizeOptionalTimeout(deps.getAiRequestTimeoutMs());
  if (mode === 'wait') {
    return {
      mode,
      ...(totalTimeoutMs !== undefined ? { totalTimeoutMs } : {}),
    };
  }

  const firstActivityTimeoutMs = normalizeOptionalTimeout(
    deps.getAiRequestFirstTokenTimeoutMs?.() ?? totalTimeoutMs
  );
  const idleTimeoutMs = normalizeOptionalTimeout(
    deps.getAiRequestIdleTimeoutMs?.() ?? totalTimeoutMs
  );
  const hardDeadlineMs = normalizeOptionalTimeout(
    deps.getAiRequestHardDeadlineMs?.()
  );
  return {
    mode,
    ...(firstActivityTimeoutMs !== undefined ? { firstActivityTimeoutMs } : {}),
    ...(idleTimeoutMs !== undefined ? { idleTimeoutMs } : {}),
    ...(hardDeadlineMs !== undefined ? { hardDeadlineMs } : {}),
  };
};

/** 中文：为等待型和流式 Facade 构造同一份请求级公共选项。 */
const createAiTransportRequestOptions = (
  /** 中文：提供 Token 观测和计时策略的公共任务依赖。 */
  deps: AiTaskExecutionDeps,
  /** 中文：本次请求开始时冻结的计时策略。 */
  timingPolicy: AiRequestTimingPolicy
): AiTaskRequestOptions => ({
  ...(deps.onTokenTelemetryChange
    ? { onTokenTelemetryChange: deps.onTokenTelemetryChange }
    : {}),
  timingPolicy,
});

/** 统一以等待 transport 执行任务；不会在 Renderer 侧启动计时器。 */
export const executeAiTransportWait = async (
  /** 中文：统一任务 transport 请求参数。 */
  input: ExecuteAiTransportWaitInput
): Promise<AiProviderTransportResult> => {
  const executeAiTask = input.deps.aiFacade.executeAiTask;
  if (!executeAiTask) {
    return Promise.reject({ code: 'provider_not_configured' } as AppError);
  }
  return executeAiTask(
    input.input,
    createAiTransportRequestOptions(
      input.deps,
      /** 中文：等待请求只使用总超时，不启用流式阶段计时。 */
      createAiRequestTimingPolicy(input.deps, 'wait')
    )
  );
};

/**
 * 以公共 Operation 的阶段计时、取消和退订语义启动流式任务。
 * 这里仅保留 Renderer 兼容会话和用户主动取消的本地交付收口。
 */
export const startAiTransportStream = (
  /** 中文：当前流式任务的取消、事件和请求参数。 */
  input: AiTransportStreamInput
): AiTaskStreamSession => {
  const streamAiTask = input.deps.aiFacade.streamAiTask;
  if (!streamAiTask) {
    throw { code: 'provider_not_configured' };
  }

  const scopeKey =
    typeof input.input === 'string'
      ? undefined
      : input.input.requestMeta?.scopeKey;
  const streamObservation = createAiStreamObservation();
  let active = true;
  let session: AiTaskStreamSession;
  let unregisterLocalCancellation: (() => void) | undefined;
  let terminalObserved = false;

  const unregister = (): void => {
    unregisterLocalCancellation?.();
    unregisterLocalCancellation = undefined;
  };

  try {
    session = streamAiTask(
      input.input,
      event => {
        if (!active) {
          return;
        }
        observeAiStreamEvent(streamObservation, event);
        const isTerminal = event.type === 'done' || event.type === 'error';
        if (isTerminal) {
          terminalObserved = true;
        }
        input.onEvent(
          event.type === 'error'
            ? {
                ...event,
                error: attachAiStreamDebug(event.error, streamObservation),
              }
            : event
        );
        if (isTerminal) {
          active = false;
          unregister();
        }
      },
      {
        /** 中文：阶段计时策略只在请求创建时生成一次，交给公共 Operation。 */
        timingPolicy: createAiRequestTimingPolicy(input.deps, 'stream'),
      }
    );
  } catch (error) {
    unregister();
    throw error;
  }

  const cancelLocalStream = (): void => {
    if (!active) {
      unregister();
      return;
    }
    active = false;
    unregister();
    session.unsubscribe();
    input.onEvent({
      type: 'error',
      error: createAiCancellationError({
        streamDebug: buildAiStreamDebug(streamObservation),
      }),
    });
  };

  const controlledSession: AiTaskStreamSession = {
    cancelMode: session.cancelMode,
    cancel: () => {
      if (!active) {
        unregister();
        return;
      }
      active = false;
      unregister();
      session.cancel();
      input.onEvent({
        type: 'error',
        error: createAiCancellationError({
          streamDebug: buildAiStreamDebug(streamObservation),
        }),
      });
    },
    unsubscribe: () => {
      if (!active) {
        unregister();
        return;
      }
      active = false;
      unregister();
      session.unsubscribe();
    },
  };

  // 中文：仅把仍存活的用户可取消流注册到作用域网关；不重建公共计时器。
  if (scopeKey && !terminalObserved && active) {
    unregisterLocalCancellation = registerAiTaskStreamCancellation(scopeKey, {
      cancel: cancelLocalStream,
    });
  }

  return controlledSession;
};
