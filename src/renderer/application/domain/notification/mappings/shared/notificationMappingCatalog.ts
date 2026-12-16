// notificationMappingCatalog defines reusable notification payload templates for error mapping.
import i18next from 'i18next';
import type { NotificationInput } from '../../types/notificationTypes';
import type { NotificationErrorSource } from './notificationErrorNormalizer';
import { createNotificationFromProductState } from './notificationProductStates';

const t = (key: string, defaultValue: string): string =>
  i18next.t(key, { ns: 'notification', defaultValue }) || defaultValue;

export const AUTH_REQUIRED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'anonymous_required',
    dedupeSuffix: 'ai',
  });

export const PROVIDER_NOT_CONFIGURED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'provider_not_configured',
    dedupeSuffix: 'ai',
  });

const noValidProviderNotification = createNotificationFromProductState({
  state: 'provider_not_configured',
  code: 'provider_not_configured',
  reason: 'available_providers_empty',
  message: t('ai.noValidProvider', '请先登录或配置有效的模型提供商。'),
  dedupeSuffix: 'ai:no_valid_provider',
});

/** 中文：无可用 AI Provider 通知在显示时按当前语言解析，不冻结应用启动时的语言。 */
export const NO_VALID_AI_PROVIDER_NOTIFICATION: NotificationInput = {
  ...noValidProviderNotification,
  messageTranslation: { key: 'ai.noValidProvider' },
  ...(noValidProviderNotification.action
    ? {
        action: {
          ...noValidProviderNotification.action,
          labelTranslation: { key: 'actions.openSettings' },
        },
      }
    : {}),
};

export const PROVIDER_SOURCE_NOT_SELECTED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_source_not_selected',
    reason: 'provider_source_not_selected',
    message: t(
      'ai.providerSourceNotSelected',
      '未选择 AI 服务来源（Server/BYOK），请在设置页面选择后重试。'
    ),
    dedupeSuffix: 'ai:provider_source_not_selected',
  });

export const ALIYUN_SERVER_CREDENTIAL_INVALID_NOTIFICATION: NotificationInput =
  {
    ...createNotificationFromProductState({
      state: 'provider_not_configured',
      code: 'provider_not_configured',
      reason: 'aliyun_server_credential_invalid',
      message: t(
        'ai.aliyunServerCredentialInvalid',
        '阿里云服务端凭证无效，请联系管理员检查服务器 ALIYUN_DASHSCOPE_API_KEY。'
      ),
      dedupeSuffix: 'ai:aliyun_server_credential_invalid',
    }),
    action: {
      id: 'contact_support',
      label: t('actions.contactSupport', '联系支持'),
    },
  };

export const ALIYUN_PROVIDER_ENDPOINT_NOT_FOUND_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'retryable_network',
    code: 'permission_denied',
    reason: 'aliyun_provider_endpoint_not_found',
    message: t(
      'ai.aliyunProviderEndpointNotFound',
      '阿里云服务商接口返回 404，请联系管理员检查 DashScope 请求地址。'
    ),
    dedupeSuffix: 'ai:aliyun_provider_endpoint_not_found',
  });

export const ALIYUN_FREE_TIER_ONLY_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'retryable_network',
    code: 'permission_denied',
    reason: 'aliyun_free_tier_only',
    message: t(
      'ai.aliyunFreeTierOnly',
      '阿里云 DashScope 免费额度已用尽，请在阿里云百炼控制台关闭 free tier only 模式或联系管理员。'
    ),
    dedupeSuffix: 'ai:aliyun_free_tier_only',
  });

export const ALIYUN_MODEL_NOT_MULTIMODAL_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_not_configured',
    reason: 'aliyun_model_not_multimodal',
    message: t(
      'ai.aliyunModelNotMultimodal',
      '当前模型不支持多模态，请切换到 qwen3.7-plus 等多模态模型，或使用 OCR 后提问。'
    ),
    dedupeSuffix: 'ai:aliyun_model_not_multimodal',
  });

export const MODEL_REASONING_NOT_SUPPORTED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_not_configured',
    reason: 'model_reasoning_not_supported',
    message: t(
      'ai.modelReasoningNotSupported',
      '当前模型不支持思考模式，请切换到支持深度思考的模型后重试。'
    ),
    dedupeSuffix: 'ai:model_reasoning_not_supported',
  });

export const OLLAMA_MODEL_NOT_CHAT_CAPABLE_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_not_configured',
    reason: 'ollama_model_not_chat_capable',
    message: t(
      'ai.ollamaModelNotChatCapable',
      '当前 Ollama 模型不支持对话生成，请在 LLM 中切换到支持 chat/generate 的模型。'
    ),
    dedupeSuffix: 'ai:ollama_model_not_chat_capable',
  });

export const PERMISSION_DENIED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'retryable_network',
    code: 'permission_denied',
    reason: 'permission_denied',
    message: t(
      'stt.permissionDenied',
      '麦克风或系统录音权限未开启，请授权后重试。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt',
  });

export const STT_MIC_PERMISSION_DENIED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'permission_denied',
    reason: 'mic_permission_denied',
    message: t(
      'stt.micPermissionDenied',
      '麦克风权限未开启，请先授权后再启动 STT。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:permission:mic',
  }),
  level: 'warning',
  action: {
    id: 'request_stt_permission',
    label: t('actions.goAuthorize', '去授权'),
  },
  secondaryAction: {
    id: 'retry_stt_start',
    label: t('actions.retryStart', '重试启动'),
  },
};

/** 开启 local 音频捕获但尚未明确选择浏览器麦克风。 */
export const LOCAL_AUDIO_DEVICE_REQUIRED_NOTIFICATION: NotificationInput = {
  level: 'warning',
  code: 'local_audio_device_required',
  reason: 'local_audio_device_required',
  message: t(
    'stt.localAudioDeviceRequired',
    '已开启本地音频捕获，请先选择本地麦克风后再启动 STT。'
  ),
  ttlMs: null,
  dedupeKey: 'stt:local-audio:device-required',
};

/** 中文：两路指向同一输入时对方继续识别，己方录音不启动。 */
export const LOCAL_AUDIO_DEVICE_CONFLICT_NOTIFICATION: NotificationInput = {
  level: 'warning',
  code: 'local_audio_device_conflict',
  reason: 'local_audio_device_conflict',
  message: t(
    'stt.localAudioDeviceConflict',
    '双方使用同一输入设备会录到相同声音，无法区分；己方录音未启动，请更换设备。'
  ),
  ttlMs: null,
  dedupeKey: 'stt:local-audio:conflict',
};

/** 中文：默认输入身份不可确认时，不声称两路已经隔离。 */
export const LOCAL_AUDIO_DEVICE_IDENTITY_UNKNOWN_NOTIFICATION: NotificationInput =
  {
    level: 'warning',
    code: 'local_audio_device_identity_unknown',
    reason: 'local_audio_device_identity_unknown',
    message: t(
      'stt.localAudioDeviceIdentityUnknown',
      '无法确认默认输入是否与另一音频设备相同，请检查设备选择。'
    ),
    ttlMs: null,
    dedupeKey: 'stt:local-audio:identity-unknown',
  };

/** 实时 STT 活跃时整轮任务会竞争资源；保持 STT 运行并提示用户稍后重试。 */
export const SESSION_REVIEW_REALTIME_STT_CONFLICT_NOTIFICATION: NotificationInput =
  {
    level: 'warning',
    code: 'session_review_realtime_stt_conflict',
    reason: 'realtime_stt_active',
    message: t(
      'replay.sessionReviewRealtimeSttConflict',
      '实时语音转写期间无法启动整轮复盘或评分。当前转写不会中断，请在结束实时转写后重试。'
    ),
    ttlMs: 8_000,
    dedupeKey: 'replay:session-review:realtime-stt-conflict',
  };

export const STT_SPEECH_PERMISSION_DENIED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'permission_denied',
    reason: 'speech_permission_denied',
    message: t(
      'stt.speechPermissionDenied',
      '语音识别权限未开启，请先授权后再启动 STT。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:permission:speech',
  }),
  level: 'warning',
  action: {
    id: 'request_stt_permission',
    label: t('actions.goAuthorize', '去授权'),
  },
  secondaryAction: {
    id: 'retry_stt_start',
    label: t('actions.retryStart', '重试启动'),
  },
};

export const STT_PERMISSION_DENIED_NOTIFICATION =
  STT_SPEECH_PERMISSION_DENIED_NOTIFICATION;

export const SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION: NotificationInput =
  {
    ...createNotificationFromProductState({
      state: 'retryable_network',
      code: 'permission_denied',
      reason: 'screen_capture_denied',
      message: t(
        'ocr.screenCapturePermissionDenied',
        '屏幕录制权限未开启，需要授权后才能截取面试题目。'
      ),
      ttlMs: null,
      dedupeSuffix: 'ocr:screen_capture_denied',
    }),
    level: 'warning',
    messageTranslation: { key: 'ocr.screenCapturePermissionDenied' },
    action: {
      id: 'open_screen_capture_settings',
      label: t('actions.goToSettings', '去设置'),
      labelTranslation: { key: 'actions.goToSettings' },
    },
  };

/** 中文：STT 采集系统音频时的屏幕录制权限通知；与 OCR 截图通知严格分开。 */
export const STT_SYSTEM_AUDIO_SCREEN_PERMISSION_DENIED_NOTIFICATION: NotificationInput =
  {
    ...createNotificationFromProductState({
      state: 'retryable_network',
      code: 'permission_denied',
      reason: 'stt_system_audio_screen_permission_denied',
      message: t(
        'stt.systemAudioScreenPermissionDenied',
        '系统音频采集需要屏幕录制权限，请授权后重试。'
      ),
      ttlMs: null,
      dedupeSuffix: 'stt:system_audio_screen_permission_denied',
    }),
    level: 'warning',
    action: {
      id: 'open_screen_capture_settings',
      label: t('actions.goToSettings', 'Go to Settings'),
    },
  };

export const SCREEN_CAPTURE_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'screenshot_capture_failed',
    message: t('ocr.screenCaptureFailed', '截图失败，请重试。'),
    ttlMs: 5_000,
    dedupeSuffix: 'ocr:screenshot_capture_failed',
  }),
  level: 'warning',
  messageTranslation: { key: 'ocr.screenCaptureFailed' },
  capabilityContext: {
    domain: 'ocr',
    normalizedReason: 'screenshot_capture_failed',
  },
  action: {
    id: 'retry',
    label: t('actions.retry', '重试'),
    labelTranslation: { key: 'actions.retry' },
  },
};

export const STT_AUTH_REQUIRED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'anonymous_required',
    code: 'permission_denied',
    reason: 'auth_required',
    message: t(
      'stt.authRequired',
      '当前语音服务需要登录授权，请先登录后再启动 STT。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt',
  });

/** 中文：Tencent 实时接口鉴权失败；明确提示凭证和服务开通状态，避免落入未知错误。 */
export const STT_TENCENT_REALTIME_AUTH_FAILED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_not_configured',
    reason: 'tencent_realtime_auth_failed',
    message: t(
      'stt.tencentRealtimeAuthFailed',
      'Tencent 实时语音识别鉴权失败，请检查 AppID、SecretId、SecretKey 和实时识别服务是否已开通。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:tencent-realtime:auth',
  });

export const STT_CAPTURE_NO_SOURCE_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'capture_no_source',
    message: t(
      'stt.captureNoSource',
      '未检测到可用系统音频源，请授权屏幕录制后重试。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:capture_no_source',
  }),
  action: {
    id: 'retry_stt_start',
    label: t('actions.retryStart', '重试启动'),
  },
};

export const STT_CAPTURE_UNAVAILABLE_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'capture_unavailable',
    message: t(
      'stt.captureUnavailable',
      '当前环境不支持系统音频采集，请切换麦克风设备后重试。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:capture_unavailable',
  }),
  action: {
    id: 'retry_stt_start',
    label: t('actions.retryStart', '重试启动'),
  },
};

export const STT_CAPTURE_START_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'capture_start_failed',
    message: t(
      'stt.captureStartFailed',
      '音频采集启动失败，请检查输入设备与系统权限后重试。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:capture_start_failed',
  }),
  action: {
    id: 'retry_stt_start',
    label: t('actions.retryStart', '重试启动'),
  },
};

export const STT_CAPTURE_NOT_READABLE_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'capture_not_readable',
    message: t(
      'stt.captureNotReadable',
      '音频设备当前不可读，请关闭占用麦克风的软件后重试。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:capture_not_readable',
  }),
  action: {
    id: 'retry_stt_start',
    label: t('actions.retryStart', '重试启动'),
  },
};

/** 中文：本地模型初始化失败与麦克风占用分开提示，便于用户选择重试或切换服务。 */
export const STT_LOCAL_RUNTIME_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'local_stt_runtime_failed',
    message: t(
      'stt.localRuntimeFailed',
      '本地语音模型启动失败，请重试或切换语音服务。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:local-runtime-failed',
  }),
  level: 'warning',
  action: {
    id: 'retry_stt_start',
    label: t('actions.retryStart', '重试启动'),
  },
};

export const STT_CAPTURE_DEVICE_NOT_FOUND_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'capture_device_not_found',
    message: t(
      'stt.captureDeviceNotFound',
      '未找到所选输入设备，请检查设备连接后重试。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:capture_device_not_found',
  }),
  action: {
    id: 'retry_stt_start',
    label: t('actions.retryStart', '重试启动'),
  },
};

export const STT_CAPTURE_OVERCONSTRAINED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'capture_overconstrained',
    message: t(
      'stt.captureOverconstrained',
      '当前采集参数与设备不兼容，请切换设备或重置设置后重试。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:capture_overconstrained',
  }),
  action: {
    id: 'retry_stt_start',
    label: t('actions.retryStart', '重试启动'),
  },
};

export const STT_PROVIDER_NOT_SUPPORTED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_not_supported',
    reason: 'provider_not_supported',
    message: t(
      'stt.providerNotSupported',
      '当前账号尚未开通该语音服务，请登录后从服务端可用列表启用。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:provider_not_supported',
  });

/** 中文：同一 Provider 下存在多个未明确的 STT Service 时，提示用户修正配置。 */
export const STT_SERVICE_AMBIGUOUS_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_not_configured',
    reason: 'stt_service_ambiguous',
    message: t(
      'stt.serviceAmbiguous',
      '当前语音服务配置存在歧义，请在设置中明确选择识别模式后重试。'
    ),
    ttlMs: null,
    dedupeSuffix: 'stt:service_ambiguous',
  });

export const STT_SERVER_PRICING_MISCONFIGURED_NOTIFICATION: NotificationInput =
  {
    ...createNotificationFromProductState({
      state: 'provider_not_configured',
      code: 'provider_not_configured',
      reason: 'server_pricing_misconfigured',
      message: t(
        'stt.serverPricingMisconfigured',
        '语音服务计费配置错误，请联系管理员修复。'
      ),
      ttlMs: null,
      dedupeSuffix: 'stt:server_pricing_misconfigured',
    }),
    level: 'error',
  };

export const STT_EMPTY_AUDIO_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'empty_audio',
    message: t('stt.emptyAudio', '未检测到有效语音，请先说话后再发送识别。'),
    ttlMs: 3000,
    dedupeSuffix: 'stt:empty_audio',
  });

export const PURCHASE_REQUIRED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'purchase_required',
    dedupeSuffix: 'ai',
  });

export const SETTLE_PURCHASE_REQUIRED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'purchase_required',
    code: 'settle_insufficient_balance',
    reason: 'settle_insufficient_balance',
    message: t(
      'usage.settleInsufficientBalance',
      '结算扣费失败，余额不足，请充值后重试。'
    ),
    dedupeSuffix: 'settle',
  });

export const AI_RETRYABLE_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'retryable_network',
    dedupeSuffix: 'ai',
  });

export const AI_INVALID_RESULT_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'retryable_network',
    code: 'invalid_ai_result',
    reason: 'invalid_ai_result',
    message: t('ai.invalidResult', 'AI 返回结果无效，请重试。'),
    dedupeSuffix: 'ai:invalid_result',
  });

export const OLLAMA_JSON_PARSE_ERROR_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'invalid_ai_result',
    reason: 'json_parse_error',
    message: t(
      'ai.ollamaJsonParseError',
      'AI 返回的内容格式不正确，可能是模型输出被截断。建议切换到更大的模型（如 deepseek-r1:14b）或重试。'
    ),
    dedupeSuffix: 'ai:ollama_json_parse_error',
    ttlMs: 10_000,
  }),
  level: 'warning',
};

export const OLLAMA_FIRST_TOKEN_TIMEOUT_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'timeout',
    reason: 'first_token',
    message: t(
      'ai.ollamaFirstTokenTimeout',
      'AI 首次响应超时，当前模型需要更长时间生成回答。建议在设置中增加 AI 超时时间（如 30-60 秒）。'
    ),
    dedupeSuffix: 'ai:ollama_first_token_timeout',
    ttlMs: 10_000,
  }),
  level: 'warning',
};

export const OLLAMA_EMPTY_RESPONSE_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'invalid_ai_result',
    reason: 'empty_response',
    message: t(
      'ai.ollamaEmptyResponse',
      'AI 返回内容不完整，可能是模型格式输出异常。建议切换到更大的模型（如 deepseek-r1:14b）或重试。'
    ),
    dedupeSuffix: 'ai:ollama_empty_response',
    ttlMs: 10_000,
  }),
  level: 'warning',
};

const ollamaConnectionRefusedNotification = createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_not_configured',
    reason: 'ollama_connection_refused',
    message: t(
      'ai.ollamaConnectionRefused',
      '无法连接到 Ollama 服务，请检查服务是否已启动。'
    ),
    dedupeSuffix: 'ai:ollama_connection_refused',
  });

/** 中文：保留翻译键，使即时提示和持久化历史都使用当前界面语言。 */
export const OLLAMA_CONNECTION_REFUSED_NOTIFICATION: NotificationInput = {
  ...ollamaConnectionRefusedNotification,
  messageTranslation: { key: 'ai.ollamaConnectionRefused' },
  ...(ollamaConnectionRefusedNotification.action
    ? { action: { ...ollamaConnectionRefusedNotification.action, labelTranslation: { key: 'actions.openSettings' } } }
    : {}),
};

export const OLLAMA_MODEL_NOT_FOUND_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_not_configured',
    reason: 'ollama_model_not_found',
    message: t(
      'ai.ollamaModelNotFound',
      '模型不存在，请运行 ollama pull <model> 下载。'
    ),
    dedupeSuffix: 'ai:ollama_model_not_found',
  });

export const REAUTH_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'reauth_required',
    dedupeSuffix: 'auth',
  });

export const EXPIRED_CODE_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'reauth_required',
    code: 'expired_code',
    message: t('auth.expiredCode', '登录验证码已过期，请重新获取后再登录。'),
    dedupeSuffix: 'auth',
  });

export const BLOCKED_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'access_blocked',
    dedupeSuffix: 'auth',
  });

export const IDEMPOTENCY_CONFLICT_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'idempotency_conflict',
    reason: 'idempotency_conflict',
    message: t('usage.idempotencyConflict', '请求状态冲突，请刷新后重试。'),
    ttlMs: null,
    dedupeSuffix: 'usage',
  }),
  level: 'warning',
};

export const USAGE_INTENT_RETRY_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'usage_intent_invalid_state',
    message: t('usage.usageIntentRetry', '请求状态待同步，请稍后重试。'),
    ttlMs: null,
    dedupeSuffix: 'usage',
  }),
  level: 'warning',
};

export const createUsageIntentExpiredNotification = (): NotificationInput => ({
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'usage_intent_expired',
    reason: 'usage_intent_expired',
    message: t('usage.usageIntentExpired', '请求已过期，请重新发起。'),
    ttlMs: null,
    dedupeSuffix: 'usage:expired',
  }),
  level: 'warning',
});

export const createFallbackUnknownNotification = (
  source: NotificationErrorSource
): NotificationInput =>
  createNotificationFromProductState({
    state: 'fatal_unknown',
    dedupeSuffix: source,
  });

export const SHORTCUT_HANDLER_ERROR_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'shortcut_handler_error',
    message: t('shortcut.handlerError', '快捷键操作执行失败，请重试。'),
    ttlMs: 5_000,
    dedupeSuffix: 'shortcut:handler_error',
  }),
  level: 'warning',
};

export const STT_BILLING_INCREMENT_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'stt_billing_increment_failed',
    message: t(
      'stt.billingIncrementFailed',
      '语音计费记录失败，本次使用可能未被计入。'
    ),
    ttlMs: 5_000,
    dedupeSuffix: 'stt:billing_increment_failed',
  }),
  level: 'warning',
};

export const STT_COMMIT_WINDOW_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'stt_commit_window_failed',
    message: t('stt.commitWindowFailed', '语音提交失败，请重试。'),
    ttlMs: 5_000,
    dedupeSuffix: 'stt:commit_window_failed',
  }),
  level: 'warning',
  action: {
    id: 'retry',
    label: t('actions.retry', '重试'),
  },
};

/** 中文：当前识别服务缺少自动提交需要的收尾能力，不能提示用户反复重试。 */
export const STT_AUTO_TURN_UNSUPPORTED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'provider_not_configured',
    code: 'provider_not_configured',
    reason: 'stt_turn_finalization_unsupported',
    message: t(
      'stt.autoTurnUnsupported',
      '当前语音服务不支持自动提问，请更换语音服务或手动提问。'
    ),
    dedupeSuffix: 'stt:auto_turn_unsupported',
  }),
  messageTranslation: { key: 'stt.autoTurnUnsupported' },
  level: 'warning',
};

export const STT_STOP_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'stt_stop_failed',
    message: t('stt.stopFailed', '语音停止失败，请重试。'),
    ttlMs: 3_000,
    dedupeSuffix: 'stt:stop_failed',
  }),
  level: 'warning',
};

/** 中文：公共音频证据保存失败，但不代表 STT Provider 或识别结果失败。 */
export const STT_AUDIO_EVIDENCE_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'audio_evidence_failed',
    message: t(
      'stt.audioEvidenceFailed',
      '音频证据保存失败，本次语音识别仍可继续，但本段音频可能无法回放。'
    ),
    ttlMs: 5_000,
    dedupeSuffix: 'stt:audio_evidence_failed',
  }),
  level: 'warning',
};

export const STT_RESET_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'stt_reset_failed',
    message: t('stt.resetFailed', '语音重置失败，请重试。'),
    ttlMs: 3_000,
    dedupeSuffix: 'stt:reset_failed',
  }),
  level: 'warning',
};

export const STT_DEBUG_REFINE_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'stt_debug_refine_failed',
    message: t('stt.debugRefineFailed', '语音调试优化失败，请重试。'),
    ttlMs: 5_000,
    dedupeSuffix: 'stt:debug_refine_failed',
  }),
  level: 'warning',
};

export const STT_PREVIEW_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'stt_preview_failed',
    message: t('stt.previewFailed', '语音预览失败，请重试。'),
    ttlMs: 3_000,
    dedupeSuffix: 'stt:preview_failed',
  }),
  level: 'warning',
};

export const STT_CLEAR_WINDOW_FAILED_NOTIFICATION: NotificationInput = {
  ...createNotificationFromProductState({
    state: 'retryable_network',
    code: 'retryable',
    reason: 'stt_clear_window_failed',
    message: t('stt.clearWindowFailed', '语音清除失败，请重试。'),
    ttlMs: 3_000,
    dedupeSuffix: 'stt:clear_window_failed',
  }),
  level: 'warning',
};

export const EXTRACTION_NETWORK_ERROR_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'retryable_network',
    code: 'extraction_network_error',
    reason: 'extraction_network_error',
    message: t('extraction.networkError', '网络连接失败，请检查网络设置后重试'),
    ttlMs: 5000,
    dedupeSuffix: 'extraction:network_error',
  });

export const EXTRACTION_EMPTY_RESULT_NOTIFICATION: NotificationInput =
  createNotificationFromProductState({
    state: 'retryable_model',
    code: 'extraction_empty_result',
    reason: 'extraction_empty_result',
    message: t(
      'extraction.emptyResult',
      '未能提取到结构化信息，建议更换更强的模型'
    ),
    ttlMs: 8000,
    dedupeSuffix: 'extraction:empty_result',
    action: {
      id: 'open_settings',
      label: t('actions.openSettings', '去设置'),
    },
  });
