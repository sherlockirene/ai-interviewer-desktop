// 将 Promise 形式的统一任务执行包装成可取消、可退订的流式会话。
import type {
  AiCancelOptions,
  AiCancelReason,
  AiProviderTransportResult,
  AiTaskStreamError,
  AiTaskStreamEvent,
  AiTaskStreamSession,
  AiTextTaskInput,
} from 'lib/ai/types';
import type { AiTokenTelemetryUpdate } from '../request/aiTokenTelemetryStore';

/** 创建统一任务流会话所需的依赖。 */
type CreateAiTaskStreamSessionInput = {
  /** 当前任务的原始输入，用于解析取消作用域。 */
  input: AiTextTaskInput;
  /** 向 Renderer 投递统一任务流事件。 */
  onEvent: (event: AiTaskStreamEvent) => void;
  /** 执行一次统一任务请求并转发原始文本事件。 */
  generate: (
    /** 当前任务输入。 */
    input: AiTextTaskInput,
    /** Preload 执行核心产生的统一任务事件。 */
    onStreamEvent: (event: AiTaskStreamEvent) => void,
    /** 中文：当前请求的 Token 更新观察器。 */
    onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void
  ) => Promise<AiProviderTransportResult>;
  /** 中文：当前请求的 Token 更新观察器。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 取消当前作用域内的共享执行请求。 */
  cancel: (reason?: AiCancelReason, options?: AiCancelOptions) => void;
  /** 将执行异常转换成跨进程安全错误。 */
  normalizeError: (error: unknown) => AiTaskStreamError;
};

const resolveCancelScopeKey = (
  /** 用于读取 requestMeta.scopeKey 的统一任务输入。 */
  input: AiTextTaskInput
): string | undefined => {
  if (typeof input === 'string') {
    return undefined;
  }
  return input.requestMeta?.scopeKey;
};

/** 创建唯一任务执行入口使用的流式会话。 */
export const createAiTaskStreamSession = ({
  input,
  onEvent,
  generate,
  cancel,
  normalizeError,
  onTokenTelemetryChange,
}: CreateAiTaskStreamSessionInput): AiTaskStreamSession => {
  let active = true;
  let terminalEmitted = false;
  const emit = (event: AiTaskStreamEvent) => {
    if (!active || terminalEmitted) {
      return;
    }
    onEvent(event);
  };
  const emitTerminal = (event: AiTaskStreamEvent) => {
    if (!active || terminalEmitted) {
      return;
    }
    terminalEmitted = true;
    active = false;
    onEvent(event);
  };

  void generate(input, emit, onTokenTelemetryChange)
    .then(result => {
      emitTerminal({ type: 'done', result });
    })
    .catch(error => {
      emitTerminal({
        type: 'error',
        error: normalizeError(error),
      });
    });

  return {
    cancelMode: 'hard',
    cancel: () => {
      if (!active || terminalEmitted) {
        return;
      }
      active = false;
      cancel('user_interrupt', {
        scopeKey: resolveCancelScopeKey(input),
      });
    },
    unsubscribe: () => {
      active = false;
    },
  };
};
