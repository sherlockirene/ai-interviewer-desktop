// Unit tests for auth/ai error-to-notification mapping coverage.
import type { Logger } from 'lib/logger/Logger';
import type { AuthDomainErrorCode } from 'shared/auth/types';
import { describe, expect, it, vi } from 'vitest';
import {
  mapErrorToNotification,
  mapAiErrorToNotification,
  mapAuthErrorToNotification,
} from '../mappings/shared/notificationMappings';
import {
  SCREEN_CAPTURE_FAILED_NOTIFICATION,
  SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION,
  SHORTCUT_HANDLER_ERROR_NOTIFICATION,
  STT_AUDIO_EVIDENCE_FAILED_NOTIFICATION,
  STT_BILLING_INCREMENT_FAILED_NOTIFICATION,
  STT_COMMIT_WINDOW_FAILED_NOTIFICATION,
  STT_STOP_FAILED_NOTIFICATION,
  STT_RESET_FAILED_NOTIFICATION,
} from '../mappings/shared/notificationMappingCatalog';

describe('notificationMappings', () => {
  it('Ollama 连接错误保存正文和操作的翻译键', () => {
    const notification = mapAiErrorToNotification({
      code: 'provider_not_configured',
      reason: 'ollama_connection_refused',
    });
    expect(notification?.messageTranslation).toEqual({ key: 'ai.ollamaConnectionRefused' });
    expect(notification?.action?.labelTranslation).toEqual({ key: 'actions.openSettings' });
  });
  it('跨 Provider 的读图守门错误进入明确消息而非未知错误', () => {
    expect(mapAiErrorToNotification({ code: 'capability_unavailable', reason: 'image_input_unavailable' })).toMatchObject({ reason: 'image_input_unavailable', messageTranslation: { key: 'ai.imageInputUnavailable' } });
  });
  it('目录刷新通知保存翻译引用而非生成时的能力名称', () => {
    const notification = mapAiErrorToNotification(
      {
        code: 'retryable',
        reason: 'model_catalog_refresh_failed',
      },
      {
        domain: 'embedding',
        providerId: 'aliyun',
        providerDisplayName: '阿里云 DashScope',
        source: 'byok',
      }
    );

    expect(notification?.messageTranslation).toMatchObject({
      key: 'ai.capabilityCatalogRefreshFailed',
      params: {
        provider: '阿里云 DashScope',
        capability: { key: 'ai.capabilityLabels.embedding' },
      },
    });
    expect(notification?.action?.labelTranslation).toEqual({
      key: 'actions.openSettings',
    });
  });

  it('maps public audio evidence failures without treating STT recognition as failed', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        code: 'retryable',
        reason: 'audio_evidence_append_failed',
      },
    });

    expect(result).toEqual(
      expect.objectContaining({
        notification: STT_AUDIO_EVIDENCE_FAILED_NOTIFICATION,
        productState: 'retryable_network',
      })
    );
  });

  it('maps ai auth_required errors to go_login notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'permission_denied',
      reason: 'auth_required',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'permission_denied',
        reason: 'auth_required',
        action: {
          id: 'go_login',
          label: 'Sign In',
        },
      })
    );
  });

  it('maps invalid_ai_result to explicit AI invalid result notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'invalid_ai_result',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        code: 'invalid_ai_result',
        message: 'AI returned invalid result. Please retry.',
      })
    );
  });

  it('maps invalid_ai_result with json_parse_error reason to Ollama-specific guidance', () => {
    const notification = mapAiErrorToNotification({
      code: 'invalid_ai_result',
      reason: 'json_parse_error',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        code: 'invalid_ai_result',
        reason: 'json_parse_error',
        message:
          'AI returned malformed content, possibly truncated output. Consider switching to a larger model (e.g. deepseek-r1:14b) or retry.',
        level: 'warning',
        ttlMs: 10_000, // Longer duration for lengthy messages
      })
    );
  });

  it('maps first_token timeout to settings guidance without action button', () => {
    // DeepSeek R1 models need longer timeout for first token
    // User requirement: Ollama errors should not have action buttons
    const notification = mapAiErrorToNotification({
      code: 'timeout',
      reason: 'first_token',
      timeoutMs: 10000,
    });

    expect(notification).toEqual(
      expect.objectContaining({
        code: 'timeout',
        reason: 'first_token',
        message:
          'AI first token timeout. Current model needs more time. Consider increasing AI timeout in settings (e.g. 30-60 seconds).',
        level: 'warning',
        ttlMs: 10_000, // Longer duration for lengthy messages
      })
    );
    // Verify no action button is present
    expect(notification?.action).toBeUndefined();
  });

  it('maps empty_response to model guidance', () => {
    // Models like deepseek-r1:8b sometimes return content without proper format
    const notification = mapAiErrorToNotification({
      code: 'invalid_ai_result',
      reason: 'empty_response',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        code: 'invalid_ai_result',
        reason: 'empty_response',
        message:
          'AI returned incomplete content, possibly abnormal model output. Consider switching to a larger model (e.g. deepseek-r1:14b) or retry.',
        level: 'warning',
        ttlMs: 10_000, // Longer duration for lengthy messages
      })
    );
  });

  it('maps stt auth_required errors to go_login notification', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: { code: 'permission_denied', reason: 'auth_required' },
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'permission_denied',
        reason: 'auth_required',
        action: {
          id: 'go_login',
          label: 'Sign In',
        },
      })
    );
  });

  it('maps permission_denied without auth_required to STT permission notification', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: { code: 'permission_denied', reason: 'speech_permission_denied' },
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'permission_denied',
        reason: 'speech_permission_denied',
        message: 'Speech recognition permission not granted. Please authorize before starting STT.',
        ttlMs: null,
        action: {
          id: 'request_stt_permission',
          label: 'Authorize',
        },
        secondaryAction: {
          id: 'retry_stt_start',
          label: 'Retry Start',
        },
      })
    );
  });

  it('maps aliyun free-tier-only provider denial to aliyun quota notification', () => {
    const result = mapErrorToNotification({
      source: 'ai',
      error: {
        code: 'permission_denied',
        reason: 'aliyun_free_tier_only',
        message:
          'Aliyun DashScope free quota has been exhausted. Disable free tier only mode in the Bailian console or contact admin.',
      },
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'permission_denied',
        reason: 'aliyun_free_tier_only',
        message:
          'Aliyun DashScope free quota has been exhausted. Disable free tier only mode in the Bailian console or contact admin.',
      })
    );
    expect(result.productState).toBe('retryable_network');
  });

  it('maps stt mic permission denied to microphone authorization notification', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        code: 'permission_denied',
        reason: 'mic_permission_denied',
      },
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'permission_denied',
        reason: 'mic_permission_denied',
        message: 'Microphone permission not granted. Please authorize before starting STT.',
      })
    );
  });

  it('maps STT system-audio screen permission denial to an STT-specific notification', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        // 中文：系统音频采集失败的权限属于屏幕录制，不是 Speech 权限。
        code: 'permission_denied',
        reason: 'screen_permission_denied',
      },
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'permission_denied',
        reason: 'stt_system_audio_screen_permission_denied',
        message: 'System audio capture requires screen recording permission.',
        action: {
          id: 'open_screen_capture_settings',
          label: 'Go to Settings',
        },
      })
    );
  });

  it('maps stt capture_no_source to explicit screen-source notification', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        code: 'retryable',
        reason: 'capture_no_source',
      },
    });
    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'retryable',
        reason: 'capture_no_source',
        message: 'No system audio source detected. Please authorize screen recording and retry.',
      })
    );
  });

  it('maps Tencent realtime 4002 to explicit authentication guidance', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        /** 中文：4002 是 Tencent 实时识别接口返回的鉴权失败码。 */
        code: 'retryable',
        /** 中文：Provider Adapter 保留原始错误码供公共通知层识别。 */
        reason: 'tencent_realtime_provider_4002',
      },
    });

    expect(result).toMatchObject({
      productState: 'provider_not_configured',
      notification: expect.objectContaining({
        code: 'provider_not_configured',
        reason: 'tencent_realtime_auth_failed',
        message: expect.stringContaining('Tencent'),
      }),
    });
  });

  it('maps stt capture_unavailable to environment capability notification', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        code: 'retryable',
        reason: 'capture_unavailable',
      },
    });
    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'retryable',
        reason: 'capture_unavailable',
        message: 'System audio capture not supported in this environment. Please switch microphone device and retry.',
      })
    );
  });

  it('maps stt capture_not_readable to occupied-device notification', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        code: 'retryable',
        reason: 'capture_not_readable',
      },
    });
    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'retryable',
        reason: 'capture_not_readable',
        message: 'Audio device is currently unreadable. Please close software occupying the microphone and retry.',
        action: {
          id: 'retry_stt_start',
          label: 'Retry Start',
        },
      })
    );
  });

  it('maps local STT runtime failure to explicit retry guidance', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        /** 中文：本地模型已加载到 Provider，但运行时初始化失败。 */
        code: 'retryable',
        /** 中文：稳定原因不能依赖底层 Error.message。 */
        reason: 'local_stt_runtime_failed',
        /** 中文：底层诊断文案不应覆盖用户可理解的产品提示。 */
        message: 'model initialization failed',
      },
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'retryable',
        reason: 'local_stt_runtime_failed',
        message: expect.any(String),
        action: {
          id: 'retry_stt_start',
          label: expect.any(String),
        },
      })
    );
    expect(result.notification?.message).not.toBe(
      'Request failed. Please try again later.'
    );
  });

  it('maps stt provider_not_supported to explicit provider-catalog notification', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        code: 'fatal',
        reason: 'provider_not_supported',
      },
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'provider_not_supported',
        reason: 'provider_not_supported',
        message: 'This speech service is not enabled for your account. Please sign in and enable from server available list.',
      })
    );
    expect(result.productState).toBe('provider_not_configured');
  });

  it('maps stt provider_not_supported from details.reason without fallback', () => {
    const logger = {
      warn: vi.fn(),
    } as unknown as Logger;
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        code: 'fatal',
        details: {
          reason: 'provider_not_supported',
        },
      },
      logger,
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'provider_not_supported',
        reason: 'provider_not_supported',
      })
    );
    expect(logger.warn).not.toHaveBeenCalledWith(
      'notification.mapping.fallback',
      expect.anything()
    );
  });

  it('maps ambiguous STT Service selection to explicit configuration guidance', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        /** 中文：路由层不能决定同一 Provider 下的多个 Service。 */
        code: 'ambiguous_service',
        /** 中文：保留发生歧义的 Provider，便于日志和诊断关联。 */
        providerId: 'test-dual-shape',
      },
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        /** 中文：用户需要看到这是配置问题，而不是网络请求失败。 */
        code: 'provider_not_configured',
        reason: 'stt_service_ambiguous',
      })
    );
    expect(result.productState).toBe('provider_not_configured');
  });

  it('maps stt empty_audio to explicit retry notification', () => {
    const result = mapErrorToNotification({
      source: 'stt',
      error: {
        code: 'retryable',
        reason: 'empty_audio',
      },
    });

    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'retryable',
        reason: 'empty_audio',
        message: 'No valid speech detected. Please speak before sending for recognition.',
      })
    );
  });

  it('maps auth rate_limited to detailed retry notification', () => {
    const notification = mapAuthErrorToNotification({
      code: 'rate_limited',
      message: 'too many requests',
      retryAfterSeconds: 12,
      retryAfterMode: 'exact',
      limitCategory: 'rate_window',
      policy: 'auth_password_login',
      planId: 'pro',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'rate_limited',
        message: 'Reached login rate limit for pro plan. Retry in 12 seconds.',
      })
    );
  });

  const REAUTH_AUTH_CODES: AuthDomainErrorCode[] = [
    'token_expired',
    'token_invalid',
    'session_revoked',
    'refresh_reused',
    'unauthorized',
  ];
  it.each(REAUTH_AUTH_CODES)('maps auth %s to reauth notification', code => {
    const notification = mapAuthErrorToNotification({
      code,
      message: 'auth session invalid',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'session_invalid',
        action: {
          id: 'go_login',
          label: 'Sign In Again',
        },
      })
    );
  });

  const BLOCKED_AUTH_CODES: AuthDomainErrorCode[] = [
    'user_banned',
    'device_banned',
  ];
  it.each(BLOCKED_AUTH_CODES)('maps auth %s to blocked notification', code => {
    const notification = mapAuthErrorToNotification({
      code,
      message: 'access blocked',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'fatal',
        code: 'access_blocked',
        action: {
          id: 'contact_support',
          label: 'Contact Support',
        },
      })
    );
  });

  it('maps ai retryable(rate_limited) to detailed retry notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'retryable',
      reason: 'rate_limited',
      retryAfterSeconds: 8,
      retryAfterMode: 'upper_bound',
      limitCategory: 'concurrency',
      limitPolicy: 'provider_concurrency',
      planId: 'max',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'rate_limited',
        message: 'Reached Provider concurrency limit for max plan. Estimated recovery in up to 8 seconds (possibly sooner).',
      })
    );
  });

  it('maps ai fatal(session_revoked) to reauth notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'fatal',
      reason: 'session_revoked',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'session_invalid',
        message: 'Session expired. Please sign in again.',
        action: {
          id: 'go_login',
          label: 'Sign In Again',
        },
      })
    );
  });

  it('maps ai fatal(token_revoked) to reauth notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'fatal',
      reason: 'token_revoked',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'session_invalid',
        action: {
          id: 'go_login',
          label: 'Sign In Again',
        },
      })
    );
  });

  it('maps expired_code to reauth notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'expired_code',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'expired_code',
        message: 'Login verification code expired. Please request a new one.',
        action: {
          id: 'go_login',
          label: 'Sign In Again',
        },
      })
    );
  });

  it('rate limit notifications are persistent (ttlMs: null) so user can see retryAfterSeconds', () => {
    const notification = mapAiErrorToNotification({
      code: 'retryable',
      reason: 'rate_limited',
      retryAfterSeconds: 30,
      retryAfterMode: 'exact',
      limitCategory: 'rate_window',
      limitPolicy: 'reserve_per_min',
      planId: 'pro',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        ttlMs: null,
      })
    );
  });

  it('maps reserve_per_min to precise rate-window copy', () => {
    const notification = mapAiErrorToNotification({
      code: 'retryable',
      reason: 'rate_limited',
      details: {
        policy: 'reserve_per_min',
        reason: 'rate_limit',
        retryAfterSeconds: 47,
        retryAfterMode: 'exact',
        limitCategory: 'rate_window',
        limitSnapshot: {
          windowSeconds: 60,
          maxHits: 30,
        },
      },
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'rate_limited',
        message: 'Reached per-minute call rate limit for current login plan. Retry in 47 seconds.',
      })
    );
  });

  it('maps daily_units rate limit to reset-oriented message', () => {
    const notification = mapAiErrorToNotification({
      code: 'retryable',
      reason: 'rate_limited',
      retryAfterSeconds: 203,
      retryAfterMode: 'upper_bound',
      limitCategory: 'daily_quota',
      limitPolicy: 'daily_units',
      planId: 'free',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'rate_limited',
        message: 'Reached daily quota limit for free plan. Estimated recovery in up to 203 seconds (possibly sooner).',
      })
    );
  });

  it('maps provider_not_configured to open settings notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'provider_not_configured',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'provider_not_configured',
        action: {
          id: 'open_settings',
          label: 'Open Settings',
        },
      })
    );
  });

  it('为 BYOK 路由错误保留安全能力上下文并指向对应设置', () => {
    const notification = mapAiErrorToNotification(
      {
        code: 'provider_not_configured',
        reason: 'model_missing',
        message: 'sensitive provider response',
        credentialId: 'must-not-be-forwarded',
        apiKey: 'must-not-be-forwarded',
      },
      {
        domain: 'ai',
        providerId: 'openai',
        providerDisplayName: 'OpenAI',
        serviceId: 'llm',
        source: 'byok',
      }
    );

    expect(notification).toMatchObject({
      action: {
        id: 'open_settings',
        settingsTarget: {
          section: 'provider',
          domain: 'ai',
          providerId: 'openai',
        },
      },
      capabilityContext: {
        domain: 'ai',
        providerId: 'openai',
        serviceId: 'llm',
        source: 'byok',
        normalizedReason: 'model_missing',
      },
    });
    expect(notification?.message).toContain('OpenAI');
    expect(notification?.message).toContain('Settings');
    expect(JSON.stringify(notification)).not.toContain('must-not-be-forwarded');
    expect(notification?.message).not.toContain('sensitive provider response');
  });

  it('服务端能力配置错误联系管理员，不引导用户编辑 BYOK 凭据', () => {
    const notification = mapAiErrorToNotification(
      { code: 'provider_not_configured', reason: 'server_route_unavailable' },
      {
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
      }
    );

    expect(notification).toMatchObject({
      action: { id: 'contact_support' },
      capabilityContext: {
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
      },
    });
    expect(notification?.message).toContain('admin');
    expect(notification?.message).not.toContain('BYOK');
    expect(notification?.message).not.toContain('API key');
  });

  it('不把看起来像凭据或自由文本的错误原因放入通知上下文', () => {
    const notification = mapAiErrorToNotification(
      { code: 'provider_not_configured', reason: 'sk-secret-value-123' },
      {
        domain: 'ai',
        providerId: 'openai',
        providerDisplayName: 'OpenAI',
        source: 'byok',
        normalizedReason: 'sk-another-secret',
      }
    );

    expect(notification?.capabilityContext?.normalizedReason).not.toContain('sk-secret');
    expect(notification?.capabilityContext?.normalizedReason).not.toContain(
      'sk-another-secret'
    );
    expect(JSON.stringify(notification)).not.toContain('sk-secret');
    expect(JSON.stringify(notification)).not.toContain('sk-another-secret');
  });

  it('网络错误即使携带 Server 路由上下文仍保留原有重试语义', () => {
    const notification = mapAiErrorToNotification(
      { code: 'retryable', reason: 'network_error' },
      {
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
      }
    );

    expect(notification).toMatchObject({
      code: 'retryable',
      capabilityContext: {
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
        normalizedReason: 'network_error',
      },
    });
    expect(notification?.action?.id).not.toBe('open_settings');
    expect(notification?.message).toContain('Please try again later.');
  });

  it('保留已有的 Provider 专项错误文案，不被通用能力提示覆盖', () => {
    const notification = mapAiErrorToNotification(
      { code: 'provider_not_configured', reason: 'ollama_connection_refused' },
      {
        domain: 'ai',
        providerId: 'ollama',
        providerDisplayName: 'Ollama',
        serviceId: 'llm',
        source: 'byok',
      }
    );

    expect(notification?.message).toContain('Cannot connect to Ollama service');
    expect(notification?.capabilityContext).toMatchObject({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      normalizedReason: 'ollama_connection_refused',
    });
  });

  it.each(['embedding', 'stt', 'ocr'] as const)(
    '公共通知契约保留 %s 能力域上下文',
    domain => {
      const result = mapErrorToNotification({
        source: 'ai',
        error: { code: 'provider_not_configured', reason: 'route_missing' },
        capabilityContext: { domain, providerId: 'provider-x', source: 'byok' },
      });

      expect(result.notification?.capabilityContext).toEqual({
        domain,
        providerId: 'provider-x',
        source: 'byok',
        normalizedReason: 'route_missing',
      });
      expect(result.notification?.action).toMatchObject({
        id: 'open_settings',
        settingsTarget: {
          section: 'provider',
          domain,
          providerId: 'provider-x',
        },
      });
    }
  );

  it('maps an empty AI provider set to the login-or-configure guidance', () => {
    const notification = mapAiErrorToNotification({
      code: 'provider_not_configured',
      reason: 'available_providers_empty',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        code: 'provider_not_configured',
        reason: 'available_providers_empty',
        message: 'Please sign in or configure a valid model provider.',
        messageTranslation: { key: 'ai.noValidProvider' },
        action: {
          id: 'open_settings',
          label: 'Open Settings',
          labelTranslation: { key: 'actions.openSettings' },
        },
      })
    );
  });

  it('maps provider_source_not_selected to open settings notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'provider_source_not_selected',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        code: 'provider_source_not_selected',
        action: {
          id: 'open_settings',
          label: 'Open Settings',
        },
      })
    );
  });

  it('maps aliyun server credential invalid to explicit admin hint', () => {
    const notification = mapAiErrorToNotification({
      code: 'provider_not_configured',
      reason: 'aliyun_server_credential_invalid',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'provider_not_configured',
        reason: 'aliyun_server_credential_invalid',
        message:
          'Aliyun server credential invalid. Please contact admin to check ALIYUN_DASHSCOPE_API_KEY.',
        action: {
          id: 'contact_support',
          label: 'Contact Support',
        },
      })
    );
  });

  it('maps ollama non-chat model error to explicit model guidance', () => {
    const notification = mapAiErrorToNotification({
      code: 'provider_not_configured',
      reason: 'ollama_model_not_chat_capable',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'provider_not_configured',
        reason: 'ollama_model_not_chat_capable',
        message:
          'Current Ollama model does not support chat generation. Please switch to a chat/generate capable model in LLM settings.',
        action: {
          id: 'open_settings',
          label: 'Open Settings',
        },
      })
    );
  });

  it('maps ai fatal(insufficient_balance) to purchase notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'fatal',
      reason: 'insufficient_balance',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'insufficient_balance',
        message: 'Insufficient balance. Please recharge to continue.',
        action: {
          id: 'open_web_purchase',
          label: 'Recharge',
        },
      })
    );
  });

  it('maps ai code(insufficient_balance) to purchase notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'insufficient_balance',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'insufficient_balance',
        action: {
          id: 'open_web_purchase',
          label: 'Recharge',
        },
      })
    );
  });

  it('maps settle_insufficient_balance to purchase notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'fatal',
      reason: 'settle_insufficient_balance',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'settle_insufficient_balance',
        message: 'Settlement deduction failed. Insufficient balance. Please recharge.',
        action: {
          id: 'open_web_purchase',
          label: 'Recharge',
        },
      })
    );
  });

  it('maps idempotency_conflict to retry notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'idempotency_conflict',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'idempotency_conflict',
        message: 'Request state conflict. Please refresh and retry.',
      })
    );
  });

  it('maps usage_intent_invalid_state to retry notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'usage_intent_invalid_state',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'usage_intent_invalid_state',
        message: 'Request state pending sync. Please retry later.',
      })
    );
  });

  it('maps usage_intent_expired to retry notification', () => {
    const notification = mapAiErrorToNotification({
      code: 'usage_intent_expired',
    });

    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'usage_intent_expired',
        reason: 'usage_intent_expired',
        message: 'Request expired. Please initiate again.',
      })
    );
  });

  it('downgrades unknown ai errors to fatal_unknown and logs trace', () => {
    const logger = {
      warn: vi.fn(),
    };
    const result = mapErrorToNotification({
      source: 'ai',
      error: { code: 'mystery_failure', reason: '???' },
      logger: logger as unknown as Logger,
    });

    expect(result.productState).toBe('fatal_unknown');
    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'fatal_unknown',
      })
    );
    expect(logger.warn).toHaveBeenCalledWith(
      'notification.mapping.fallback',
      expect.objectContaining({
        source: 'ai',
        rawCode: 'mystery_failure',
        rawReason: '???',
        fallbackState: 'fatal_unknown',
      })
    );
  });

  it('downgrades unknown auth errors to fatal_unknown and logs trace', () => {
    const logger = {
      warn: vi.fn(),
    };
    const result = mapErrorToNotification({
      source: 'auth',
      error: { code: 'new_auth_code', reason: 'unexpected' },
      logger: logger as unknown as Logger,
    });

    expect(result.productState).toBe('fatal_unknown');
    expect(result.notification).toEqual(
      expect.objectContaining({
        code: 'fatal_unknown',
      })
    );
    expect(logger.warn).toHaveBeenCalledWith(
      'notification.mapping.fallback',
      expect.objectContaining({
        source: 'auth',
        rawCode: 'new_auth_code',
        rawReason: 'unexpected',
      })
    );
  });

  describe('screenshot capture notifications', () => {
    it('SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION has correct structure', () => {
      expect(SCREEN_CAPTURE_PERMISSION_DENIED_NOTIFICATION).toEqual(
        expect.objectContaining({
          level: 'warning',
          code: 'permission_denied',
          reason: 'screen_capture_denied',
          message: 'Screen recording permission not granted. Authorization required to capture interview questions.',
          ttlMs: null,
          action: {
            id: 'open_screen_capture_settings',
            label: 'Go to Settings',
            labelTranslation:{key:'actions.goToSettings'},
          },
        })
      );
    });

    it('SCREEN_CAPTURE_FAILED_NOTIFICATION has correct structure for non-permission errors', () => {
      expect(SCREEN_CAPTURE_FAILED_NOTIFICATION).toEqual(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'screenshot_capture_failed',
          message: 'Screenshot failed. Please retry.',
          ttlMs: 5000,
          action: {
            id: 'retry',
            label: 'Retry',
            labelTranslation:{key:'actions.retry'},
          },
        })
      );
      expect(SCREEN_CAPTURE_FAILED_NOTIFICATION.dedupeKey).toContain('ocr');
    });

    it('SHORTCUT_HANDLER_ERROR_NOTIFICATION has correct structure', () => {
      expect(SHORTCUT_HANDLER_ERROR_NOTIFICATION).toEqual(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'shortcut_handler_error',
          ttlMs: 5000,
        })
      );
      expect(SHORTCUT_HANDLER_ERROR_NOTIFICATION.message).toContain('Shortcut');
      expect(SHORTCUT_HANDLER_ERROR_NOTIFICATION.dedupeKey).toContain(
        'shortcut'
      );
    });

    it('STT_BILLING_INCREMENT_FAILED_NOTIFICATION has correct structure', () => {
      expect(STT_BILLING_INCREMENT_FAILED_NOTIFICATION).toEqual(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_billing_increment_failed',
          ttlMs: 5000,
        })
      );
      expect(STT_BILLING_INCREMENT_FAILED_NOTIFICATION.message).toContain('billing');
      expect(STT_BILLING_INCREMENT_FAILED_NOTIFICATION.dedupeKey).toContain(
        'stt:billing'
      );
    });

    it('STT_COMMIT_WINDOW_FAILED_NOTIFICATION has correct structure with retry action', () => {
      expect(STT_COMMIT_WINDOW_FAILED_NOTIFICATION).toEqual(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_commit_window_failed',
          ttlMs: 5000,
          action: {
            id: 'retry',
            label: 'Retry',
          },
        })
      );
      expect(STT_COMMIT_WINDOW_FAILED_NOTIFICATION.message).toContain('commit');
      expect(STT_COMMIT_WINDOW_FAILED_NOTIFICATION.dedupeKey).toContain(
        'stt:commit'
      );
    });

    it('STT_STOP_FAILED_NOTIFICATION has correct structure', () => {
      expect(STT_STOP_FAILED_NOTIFICATION).toEqual(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_stop_failed',
          ttlMs: 3000,
        })
      );
      expect(STT_STOP_FAILED_NOTIFICATION.message).toContain('stop');
      expect(STT_STOP_FAILED_NOTIFICATION.dedupeKey).toContain('stt:stop');
    });

    it('STT_RESET_FAILED_NOTIFICATION has correct structure', () => {
      expect(STT_RESET_FAILED_NOTIFICATION).toEqual(
        expect.objectContaining({
          level: 'warning',
          code: 'retryable',
          reason: 'stt_reset_failed',
          ttlMs: 3000,
        })
      );
      expect(STT_RESET_FAILED_NOTIFICATION.message).toContain('reset');
      expect(STT_RESET_FAILED_NOTIFICATION.dedupeKey).toContain('stt:reset');
    });
  });
});
