// Shared AI/replay notification mapping helpers.
import { createRateLimitedNotification } from '../../formatters/notificationRateLimitFormatter';
import { IMAGE_INPUT_UNAVAILABLE_NOTIFICATION } from '../shared/modelCapabilityNotifications';
import type {
  ErrorLike,
  NotificationMappingResult,
} from '../shared/notificationErrorNormalizer';
import {
  AI_INVALID_RESULT_NOTIFICATION,
  AI_RETRYABLE_NOTIFICATION,
  ALIYUN_FREE_TIER_ONLY_NOTIFICATION,
  ALIYUN_MODEL_NOT_MULTIMODAL_NOTIFICATION,
  ALIYUN_PROVIDER_ENDPOINT_NOT_FOUND_NOTIFICATION,
  ALIYUN_SERVER_CREDENTIAL_INVALID_NOTIFICATION,
  AUTH_REQUIRED_NOTIFICATION,
  BLOCKED_NOTIFICATION,
  EXPIRED_CODE_NOTIFICATION,
  IDEMPOTENCY_CONFLICT_NOTIFICATION,
  MODEL_REASONING_NOT_SUPPORTED_NOTIFICATION,
  NO_VALID_AI_PROVIDER_NOTIFICATION,
  OLLAMA_CONNECTION_REFUSED_NOTIFICATION,
  OLLAMA_EMPTY_RESPONSE_NOTIFICATION,
  OLLAMA_FIRST_TOKEN_TIMEOUT_NOTIFICATION,
  OLLAMA_JSON_PARSE_ERROR_NOTIFICATION,
  OLLAMA_MODEL_NOT_CHAT_CAPABLE_NOTIFICATION,
  OLLAMA_MODEL_NOT_FOUND_NOTIFICATION,
  PERMISSION_DENIED_NOTIFICATION,
  PROVIDER_NOT_CONFIGURED_NOTIFICATION,
  PROVIDER_SOURCE_NOT_SELECTED_NOTIFICATION,
  PURCHASE_REQUIRED_NOTIFICATION,
  REAUTH_NOTIFICATION,
  SETTLE_PURCHASE_REQUIRED_NOTIFICATION,
  USAGE_INTENT_RETRY_NOTIFICATION,
  createUsageIntentExpiredNotification,
} from '../shared/notificationMappingCatalog';
import {
  isBlockedSignal,
  isPurchaseSignal,
  isReauthSignal,
  isSettlePurchaseSignal,
  isUsageRetrySignal,
  normalizeSignal,
} from '../shared/notificationMappingSignals';

export const mapSharedNotification = (input: {
  parsed: ErrorLike;
  trace: NotificationMappingResult['trace'];
}): NotificationMappingResult | null => {
  if (
    input.parsed.code === 'permission_denied' &&
    typeof input.parsed.reason === 'string' &&
    input.parsed.reason === 'auth_required'
  ) {
    return {
      notification: AUTH_REQUIRED_NOTIFICATION,
      productState: 'anonymous_required',
      trace: input.trace,
    };
  }

  if (input.parsed.code === 'permission_denied') {
    if (normalizeSignal(input.parsed.reason) === 'aliyun_free_tier_only') {
      return {
        notification: ALIYUN_FREE_TIER_ONLY_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (
      normalizeSignal(input.parsed.reason) ===
      'aliyun_provider_endpoint_not_found'
    ) {
      return {
        notification: ALIYUN_PROVIDER_ENDPOINT_NOT_FOUND_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    return {
      notification: PERMISSION_DENIED_NOTIFICATION,
      productState: 'retryable_network',
      trace: input.trace,
    };
  }

  if (
    isReauthSignal(input.parsed.code) ||
    isReauthSignal(input.parsed.reason)
  ) {
    return {
      notification: REAUTH_NOTIFICATION,
      productState: 'reauth_required',
      trace: input.trace,
    };
  }

  if (
    isBlockedSignal(input.parsed.code) ||
    isBlockedSignal(input.parsed.reason)
  ) {
    return {
      notification: BLOCKED_NOTIFICATION,
      productState: 'access_blocked',
      trace: input.trace,
    };
  }

  if (
    isPurchaseSignal(input.parsed.code) ||
    isPurchaseSignal(input.parsed.reason)
  ) {
    return {
      notification: PURCHASE_REQUIRED_NOTIFICATION,
      productState: 'purchase_required',
      trace: input.trace,
    };
  }

  if (
    isSettlePurchaseSignal(input.parsed.code) ||
    isSettlePurchaseSignal(input.parsed.reason)
  ) {
    return {
      notification: SETTLE_PURCHASE_REQUIRED_NOTIFICATION,
      productState: 'purchase_required',
      trace: input.trace,
    };
  }

  if (normalizeSignal(input.parsed.code) === 'expired_code') {
    return {
      notification: EXPIRED_CODE_NOTIFICATION,
      productState: 'reauth_required',
      trace: input.trace,
    };
  }

  if (
    isUsageRetrySignal(input.parsed.code) ||
    isUsageRetrySignal(input.parsed.reason)
  ) {
    const usageSignal =
      normalizeSignal(input.parsed.code) ??
      normalizeSignal(input.parsed.reason);
    if (usageSignal === 'idempotency_conflict') {
      return {
        notification: IDEMPOTENCY_CONFLICT_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    if (usageSignal === 'usage_intent_expired') {
      return {
        notification: createUsageIntentExpiredNotification(),
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    return {
      notification: USAGE_INTENT_RETRY_NOTIFICATION,
      productState: 'retryable_network',
      trace: input.trace,
    };
  }

  if (
    input.parsed.code === 'rate_limited' ||
    (typeof input.parsed.reason === 'string' &&
      input.parsed.reason === 'rate_limited')
  ) {
    return {
      notification: createRateLimitedNotification({
        retryAfterSeconds:
          input.parsed.retryAfterSeconds ??
          input.parsed.details?.retryAfterSeconds,
        retryAfterMode:
          input.parsed.retryAfterMode ?? input.parsed.details?.retryAfterMode,
        limitCategory:
          input.parsed.limitCategory ?? input.parsed.details?.limitCategory,
        limitSnapshot:
          input.parsed.limitSnapshot ?? input.parsed.details?.limitSnapshot,
        policy: input.parsed.limitPolicy ?? input.parsed.details?.policy,
        reason: input.parsed.limitReason ?? input.parsed.details?.reason,
        planId: input.parsed.planId ?? input.parsed.details?.planId,
      }),
      productState: 'retryable_limited',
      trace: input.trace,
    };
  }

  if (normalizeSignal(input.parsed.reason) === 'image_input_unavailable') {
    return {
      notification: IMAGE_INPUT_UNAVAILABLE_NOTIFICATION,
      productState: 'provider_not_configured',
      trace: input.trace,
    };
  }
  if (input.parsed.code === 'provider_not_configured') {
    if (normalizeSignal(input.parsed.reason) === 'available_providers_empty') {
      return {
        notification: NO_VALID_AI_PROVIDER_NOTIFICATION,
        productState: 'provider_not_configured',
        trace: input.trace,
      };
    }
    if (
      normalizeSignal(input.parsed.reason) ===
      'aliyun_server_credential_invalid'
    ) {
      return {
        notification: ALIYUN_SERVER_CREDENTIAL_INVALID_NOTIFICATION,
        productState: 'provider_not_configured',
        trace: input.trace,
      };
    }
    if (
      normalizeSignal(input.parsed.reason) === 'aliyun_model_not_multimodal'
    ) {
      return {
        notification: ALIYUN_MODEL_NOT_MULTIMODAL_NOTIFICATION,
        productState: 'provider_not_configured',
        trace: input.trace,
      };
    }
    if (
      normalizeSignal(input.parsed.reason) === 'model_reasoning_not_supported'
    ) {
      return {
        notification: MODEL_REASONING_NOT_SUPPORTED_NOTIFICATION,
        productState: 'provider_not_configured',
        trace: input.trace,
      };
    }
    if (
      normalizeSignal(input.parsed.reason) === 'ollama_model_not_chat_capable'
    ) {
      return {
        notification: OLLAMA_MODEL_NOT_CHAT_CAPABLE_NOTIFICATION,
        productState: 'provider_not_configured',
        trace: input.trace,
      };
    }
    if (normalizeSignal(input.parsed.reason) === 'ollama_connection_refused') {
      return {
        notification: OLLAMA_CONNECTION_REFUSED_NOTIFICATION,
        productState: 'provider_not_configured',
        trace: input.trace,
      };
    }
    if (normalizeSignal(input.parsed.reason) === 'ollama_model_not_found') {
      return {
        notification: OLLAMA_MODEL_NOT_FOUND_NOTIFICATION,
        productState: 'provider_not_configured',
        trace: input.trace,
      };
    }
    return {
      notification: PROVIDER_NOT_CONFIGURED_NOTIFICATION,
      productState: 'provider_not_configured',
      trace: input.trace,
    };
  }

  if (input.parsed.code === 'provider_source_not_selected') {
    return {
      notification: PROVIDER_SOURCE_NOT_SELECTED_NOTIFICATION,
      productState: 'provider_not_configured',
      trace: input.trace,
    };
  }

  if (input.parsed.code === 'timeout') {
    // Special handling for first token timeout with deepseek-r1 models
    if (input.parsed.reason === 'first_token') {
      return {
        notification: OLLAMA_FIRST_TOKEN_TIMEOUT_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    return {
      notification: AI_RETRYABLE_NOTIFICATION,
      productState: 'retryable_network',
      trace: input.trace,
    };
  }

  if (input.parsed.code === 'retryable') {
    return {
      notification: AI_RETRYABLE_NOTIFICATION,
      productState: 'retryable_network',
      trace: input.trace,
    };
  }

  if (input.parsed.code === 'invalid_ai_result') {
    // Special handling for JSON parse errors from local models like Ollama
    if (input.parsed.reason === 'json_parse_error') {
      return {
        notification: OLLAMA_JSON_PARSE_ERROR_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    // Special handling for empty response from models like deepseek-r1:8b
    if (input.parsed.reason === 'empty_response') {
      return {
        notification: OLLAMA_EMPTY_RESPONSE_NOTIFICATION,
        productState: 'retryable_network',
        trace: input.trace,
      };
    }
    return {
      notification: AI_INVALID_RESULT_NOTIFICATION,
      productState: 'retryable_network',
      trace: input.trace,
    };
  }

  return null;
};
