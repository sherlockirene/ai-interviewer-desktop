// STT-specific notification mapping helpers.
import type {
  ErrorLike,
  NotificationMappingResult,
} from '../shared/notificationErrorNormalizer';
import {
  STT_AUTH_REQUIRED_NOTIFICATION,
  STT_AUDIO_EVIDENCE_FAILED_NOTIFICATION,
  STT_CAPTURE_DEVICE_NOT_FOUND_NOTIFICATION,
  STT_CAPTURE_NOT_READABLE_NOTIFICATION,
  STT_CAPTURE_NO_SOURCE_NOTIFICATION,
  STT_CAPTURE_OVERCONSTRAINED_NOTIFICATION,
  STT_CAPTURE_START_FAILED_NOTIFICATION,
  STT_CAPTURE_UNAVAILABLE_NOTIFICATION,
  STT_EMPTY_AUDIO_NOTIFICATION,
  STT_LOCAL_RUNTIME_FAILED_NOTIFICATION,
  STT_MIC_PERMISSION_DENIED_NOTIFICATION,
  STT_PROVIDER_NOT_SUPPORTED_NOTIFICATION,
  STT_SERVER_PRICING_MISCONFIGURED_NOTIFICATION,
  STT_SERVICE_AMBIGUOUS_NOTIFICATION,
  STT_SPEECH_PERMISSION_DENIED_NOTIFICATION,
  STT_SYSTEM_AUDIO_SCREEN_PERMISSION_DENIED_NOTIFICATION,
  STT_TENCENT_REALTIME_AUTH_FAILED_NOTIFICATION,
} from '../shared/notificationMappingCatalog';
import { normalizeSignal } from '../shared/notificationMappingSignals';

export const mapSttNotification = (input: {
  source: NotificationMappingResult['trace']['source'];
  parsed: ErrorLike;
  trace: NotificationMappingResult['trace'];
}): NotificationMappingResult | null => {
  if (
    input.source === 'stt' &&
    normalizeSignal(input.parsed.code) === 'ambiguous_service'
  ) {
    return {
      notification: STT_SERVICE_AMBIGUOUS_NOTIFICATION,
      productState: 'provider_not_configured',
      trace: input.trace,
    };
  }

  if (input.source === 'stt' && input.parsed.code === 'permission_denied') {
    const permissionReason = normalizeSignal(input.parsed.reason);
    if (permissionReason === 'auth_required') {
      return {
        notification: STT_AUTH_REQUIRED_NOTIFICATION,
        productState: 'anonymous_required',
        trace: input.trace,
      };
    }
    if (permissionReason === 'screen_permission_denied') {
      return {
        notification: STT_SYSTEM_AUDIO_SCREEN_PERMISSION_DENIED_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    return {
      notification:
        permissionReason === 'mic_permission_denied'
          ? STT_MIC_PERMISSION_DENIED_NOTIFICATION
          : STT_SPEECH_PERMISSION_DENIED_NOTIFICATION,
      productState: 'retryable_network',
      trace: input.trace,
    };
  }

  if (input.source === 'stt' && input.parsed.code === 'retryable') {
    const sttReason = normalizeSignal(input.parsed.reason);
    if (sttReason === 'tencent_realtime_provider_4002') {
      return {
        notification: STT_TENCENT_REALTIME_AUTH_FAILED_NOTIFICATION,
        productState: 'provider_not_configured',
        trace: input.trace,
      };
    }
    if (sttReason?.startsWith('audio_evidence_')) {
      return {
        notification: STT_AUDIO_EVIDENCE_FAILED_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (sttReason === 'capture_no_source') {
      return {
        notification: STT_CAPTURE_NO_SOURCE_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (sttReason === 'capture_unavailable') {
      return {
        notification: STT_CAPTURE_UNAVAILABLE_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (sttReason === 'capture_not_readable') {
      return {
        notification: STT_CAPTURE_NOT_READABLE_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (sttReason === 'capture_device_not_found') {
      return {
        notification: STT_CAPTURE_DEVICE_NOT_FOUND_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (sttReason === 'capture_overconstrained') {
      return {
        notification: STT_CAPTURE_OVERCONSTRAINED_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (
      sttReason === 'capture_start_failed' ||
      sttReason === 'capture_unknown'
    ) {
      return {
        notification: STT_CAPTURE_START_FAILED_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (sttReason === 'empty_audio') {
      return {
        notification: STT_EMPTY_AUDIO_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (sttReason === 'local_stt_runtime_failed') {
      return {
        notification: STT_LOCAL_RUNTIME_FAILED_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
  }

  if (
    input.source === 'stt' &&
    (normalizeSignal(input.parsed.code) === 'provider_not_supported' ||
      normalizeSignal(input.parsed.reason) === 'provider_not_supported')
  ) {
    return {
      notification: STT_PROVIDER_NOT_SUPPORTED_NOTIFICATION,
      productState: 'provider_not_configured',
      trace: input.trace,
    };
  }

  if (
    input.source === 'stt' &&
    normalizeSignal(input.parsed.reason) === 'server_pricing_misconfigured'
  ) {
    return {
      notification: STT_SERVER_PRICING_MISCONFIGURED_NOTIFICATION,
      productState: 'provider_not_configured',
      trace: input.trace,
    };
  }

  return null;
};
