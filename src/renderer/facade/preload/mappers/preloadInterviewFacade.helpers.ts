// Shared helper functions for preload interview facade event mapping.
import type { AiTaskStreamError } from 'lib/ai/types';
import type { AppError, AppErrorCode } from 'shared/appError';
import type { SttProviderId, SttStreamingEvent } from 'shared/stt/types';

import type { SttEventBridge } from '../../stt/sttEventBridge';
import type { SttUnifiedEventBridge } from '../../stt/sttProviderTypes';

export const createStreamingUnavailableError = (): SttStreamingEvent => ({
  type: 'error',
  error: {
    code: 'provider_error',
    message: 'Streaming bridge unavailable.',
    retryable: false,
  },
});

const isAppErrorCode = (value: unknown): value is AppErrorCode =>
  value === 'permission_denied' ||
  value === 'provider_not_configured' ||
  value === 'retryable' ||
  value === 'fatal';

export const normalizeStreamingError = (error: unknown): SttStreamingEvent => {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const appError = error as AppError;
    const code = appError.code;
    if (isAppErrorCode(code)) {
      return {
        type: 'error',
        error: {
          code: 'provider_error',
          message: appError.message ?? code,
          retryable: code === 'retryable',
          appCode: code,
        },
      };
    }
  }
  if (typeof error === 'string') {
    return {
      type: 'error',
      error: {
        code: 'unknown',
        message: error,
      },
    };
  }
  return {
    type: 'error',
    error: {
      code: 'unknown',
      message:
        error instanceof Error ? error.message : 'Unknown streaming error.',
    },
  };
};

export const createUnifiedSttEventBridge = (
  source: SttEventBridge,
  getActiveSttProvider?: () => SttProviderId | null
): SttUnifiedEventBridge => ({
  onEvent: listener => {
    const buildProviderMeta = () => {
      const providerId = getActiveSttProvider?.() ?? null;
      return providerId ? { providerId } : undefined;
    };
    const stopPartial = source.onPartial(
      (text, context, providerMeta, segmentIdentity, textMode) => {
        listener({
          kind: 'partial',
          text,
          ...(context ? { context } : {}),
          providerMeta: providerMeta ?? buildProviderMeta(),
          ...(context ? { sessionGeneration: context.sessionGeneration } : {}),
          ...(segmentIdentity ? { segmentIdentity } : {}),
          ...(textMode ? { textMode } : {}),
        });
      }
    );
    const stopFinal = source.onFinal(
      (text, context, providerMeta, segmentIdentity, textMode) => {
        listener({
          kind: 'final',
          text,
          ...(context ? { context } : {}),
          providerMeta: providerMeta ?? buildProviderMeta(),
          ...(context ? { sessionGeneration: context.sessionGeneration } : {}),
          ...(segmentIdentity ? { segmentIdentity } : {}),
          ...(textMode ? { textMode } : {}),
        });
      }
    );
    const stopError = source.onError((error, context, providerMeta) => {
      if (typeof window !== 'undefined' && (window as any).__STT_DIAGNOSTIC__) {
        console.log(
          '[stt-diagnostic] unifiedBridge onError:',
          JSON.stringify(error)
        );
      }
      listener({
        kind: 'error',
        error,
        ...(context ? { context } : {}),
        providerMeta: providerMeta ?? buildProviderMeta(),
        ...(context ? { sessionGeneration: context.sessionGeneration } : {}),
      });
    });
    return () => {
      stopPartial?.();
      stopFinal?.();
      stopError?.();
    };
  },
});

export const normalizeAiStreamError = (error: unknown): AiTaskStreamError => {
  if (
    error &&
    typeof error === 'object' &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return {
      code: (error as { code: string }).code,
      reason:
        typeof (error as { reason?: unknown }).reason === 'string'
          ? (error as { reason: string }).reason
          : undefined,
      message: error instanceof Error ? error.message : undefined,
      retryable: (error as { code: string }).code === 'retryable',
    };
  }
  return {
    code: 'retryable',
    message: error instanceof Error ? error.message : String(error),
    retryable: true,
  };
};
