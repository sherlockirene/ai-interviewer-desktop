// STT error handler for managing runtime error handling.
import type { Logger } from 'lib/logger/Logger';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import type { NotificationCapabilityContext } from 'renderer/application/domain/notification/types/notificationTypes';
import { parseSttFlowError } from 'renderer/application/flows/stt/sttFlowErrors';
import { emitSttFlowNotification } from 'renderer/application/flows/stt/sttFlowNotifications';
import type { InterviewProductStatus } from 'renderer/application/types/InterviewApplicationTypes';

/**
 * Dependencies required for STT error handling.
 */
export type SttErrorHandlerDeps = {
  /** 中文：读取本次活动会话冻结的 STT Provider/Service/source，不读可变设置。 */
  getNotificationCapabilityContext?: () => NotificationCapabilityContext;
  getSttProviderId?: () => string;
  getSttSessionMode?: () => string;
  logger?: Logger;
  notificationCenter?: Pick<NotificationCenter, 'notify'>;
  setProductStatusOverride: (status?: InterviewProductStatus) => void;
  setLastAutoTriggeredFinalText?: (value: null) => void;
  notify: () => void;
  sttController: {
    /** 中文：把页面状态立即切到非监听态；实现可以同步或异步释放控制器。 */
    stopListening: () => void | Promise<void>;
    setCommitInFlight?: (value: boolean) => boolean;
  };
  sttFacade: {
    stopListening: () => Promise<unknown>;
  };
  cancelStreamingSession: () => Promise<void>;
};

/**
 * Error handler result indicating how the error was handled.
 */
export type SttErrorHandlerResult = {
  action: 'notify_and_continue' | 'notify_and_stop' | 'stop_only';
  productStatus?: InterviewProductStatus;
};

/**
 * Maps error to product status with a default fallback.
 */
const mapErrorToProductStatus = (
  error: unknown,
  defaultStatus: InterviewProductStatus
): InterviewProductStatus => {
  const parsed = parseSttFlowError(error);
  if (parsed.code === 'fatal') {
    return 'fatal_error';
  }
  if (parsed.code === 'permission_denied') {
    return 'permission_denied';
  }
  if (parsed.code === 'provider_not_configured') {
    return 'provider_not_configured';
  }
  if (parsed.code === 'retryable') {
    return 'retryable_error';
  }
  return defaultStatus;
};

/**
 * STT error handler for managing runtime error handling.
 */
export class SttErrorHandler {
  private readonly deps: SttErrorHandlerDeps;

  constructor(deps: SttErrorHandlerDeps) {
    this.deps = deps;
  }

  /**
   * 中文：错误已经进入终态后，先交付页面状态，再等待底层资源清理。
   * Provider 已经报告终态时，stop 可能幂等返回或以 aborted 拒绝；这些
   * 清理异常不能覆盖原始错误，也不能阻断后续的资源释放和状态通知。
   */
  private async stopSessionAfterError(): Promise<void> {
    let controllerStop: void | Promise<void>;
    try {
      controllerStop = this.deps.sttController.stopListening();
    } catch (error) {
      this.logCleanupFailure('controller.stop', error);
      controllerStop = undefined;
    }

    this.deps.setLastAutoTriggeredFinalText?.(null);
    // 中文：控制器已切出监听态后立即刷新，避免 Provider 清理阻塞页面。
    this.deps.notify();

    try {
      await controllerStop;
    } catch (error) {
      this.logCleanupFailure('controller.stop.await', error);
    }

    await this.runCleanupStep('facade.stop', () =>
      this.deps.sttFacade.stopListening()
    );
    await this.runCleanupStep('streaming.cancel', () =>
      this.deps.cancelStreamingSession()
    );
    // 中文：底层清理可能更新了公共会话，最后再同步一次最终状态。
    this.deps.notify();
  }

  /**
   * 中文：执行一个不应改变原始错误语义的最佳努力清理步骤。
   *
   * @param step 中文：清理步骤名称，用于定位是哪一层收口失败。
   * @param operation 中文：需要执行的底层清理操作。
   */
  private async runCleanupStep(
    /** 中文：发生异常时写入日志的清理步骤名称。 */
    step: string,
    /** 中文：需要执行的底层清理操作。 */
    operation: () => Promise<unknown> | unknown
  ): Promise<void> {
    try {
      await operation();
    } catch (error) {
      this.logCleanupFailure(step, error);
    }
  }

  /**
   * 中文：记录清理异常，但不让清理异常覆盖 Provider 原始错误。
   *
   * @param step 中文：发生异常的清理步骤。
   * @param error 中文：底层清理操作抛出的异常。
   */
  private logCleanupFailure(
    /** 中文：发生异常的清理步骤。 */
    step: string,
    /** 中文：底层清理操作抛出的异常。 */
    error: unknown
  ): void {
    this.deps.logger?.warn('stt.runtime.cleanup.failed', {
      step,
      message: error instanceof Error ? error.message : String(error),
    });
  }

  /**
   * Handles STT runtime error.
   */
  async handle(error: unknown): Promise<SttErrorHandlerResult> {
    // Diagnostic: log raw error before parsing
    const rawErrorSnapshot = (() => {
      try {
        return JSON.stringify(error);
      } catch {
        return String(error);
      }
    })();
    this.deps.logger?.warn('stt.runtime.error.raw', {
      rawType: typeof error,
      rawConstructor:
        error && typeof error === 'object' && 'constructor' in error
          ? ((error as { constructor?: { name?: string } }).constructor?.name ??
            null)
          : error instanceof Error
            ? error.constructor.name
            : null,
      rawErrorMessage: error instanceof Error ? error.message : null,
      rawErrorName: error instanceof Error ? error.name : null,
      rawErrorCode:
        typeof (error as { code?: unknown })?.code === 'string'
          ? (error as { code: string }).code
          : null,
      rawErrorReason:
        typeof (error as { reason?: unknown })?.reason === 'string'
          ? (error as { reason: string }).reason
          : null,
      rawErrorSnapshot,
    });

    const parsedError = parseSttFlowError(error);

    this.deps.logger?.warn('stt.runtime.error', {
      providerId: this.deps.getSttProviderId?.() ?? 'unknown',
      sttMode: this.deps.getSttSessionMode?.() ?? 'unknown',
      code: parsedError.code,
      reason: parsedError.reason,
      message: parsedError.message,
    });

    // Special handling for empty_audio: keep listening, just clear commit state
    if (parsedError.reason === 'empty_audio') {
      this.deps.sttController.setCommitInFlight?.(false);
      this.deps.notify();
      return { action: 'stop_only' };
    }

    // Standard error handling: notify and stop
    emitSttFlowNotification(
      this.deps.notificationCenter,
      error,
      this.deps.logger,
      this.deps.getNotificationCapabilityContext?.() ?? { domain: 'stt' }
    );

    const productStatus = mapErrorToProductStatus(error, 'retryable_error');
    this.deps.setProductStatusOverride(productStatus);
    await this.stopSessionAfterError();

    return { action: 'notify_and_stop', productStatus };
  }
}
