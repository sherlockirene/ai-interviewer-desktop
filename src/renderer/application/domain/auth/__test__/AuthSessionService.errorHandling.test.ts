import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAuthSessionFacade as createFacade,
  resetSettingsBeforeEach,
  setTestCapabilityRoute,
} from './AuthSessionService.test-utils';
import { AuthSessionService } from '../AuthSessionService';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { NotificationCenter } from '../../notification/core/NotificationCenter';

resetSettingsBeforeEach();

describe('AuthSessionService - errorHandling', () => {
  it('stores blocked state when login fails with banned error', async () => {
    const facade = createFacade();
    facade.loginPassword = vi.fn().mockRejectedValue({
      code: 'user_banned',
    });
    const service = new AuthSessionService(facade);

    const state = await service.loginPassword({
      email: 'blocked@example.com',
      password: 'pwd',
    });

    expect(state.session.status).toBe('blocked');
    expect(state.error?.code).toBe('user_banned');
    expect(state.guidance.action).toBe('contact_support');
    expect(state.profile).toBeNull();
  });

  it('marks expired state and reauth guidance on token_expired', async () => {
    const facade = createFacade();
    facade.refreshSession = vi.fn().mockRejectedValue({
      code: 'token_expired',
    });
    const service = new AuthSessionService(facade);

    const state = await service.refreshSession();

    expect(state.session.status).toBe('expired');
    expect(state.error?.code).toBe('token_expired');
    expect(state.guidance.action).toBe('reauth');
  });

  it.each(['token_invalid', 'session_revoked', 'refresh_reused'] as const)(
    'clears session and requires reauth on %s',
    async code => {
      const facade = createFacade();
      const service = new AuthSessionService(facade);
      await service.loginPassword({
        email: 'demo@example.com',
        password: 'pwd',
      });
      facade.refreshSession = vi.fn().mockRejectedValue({ code });

      const state = await service.refreshSession();

      expect(state.session.status).toBe('anonymous');
      expect(state.session.userId).toBeNull();
      expect(state.profile).toBeNull();
      expect(state.error?.code).toBe(code);
      expect(state.guidance.action).toBe('reauth');
    }
  );

  it.each(['user_banned', 'device_banned'] as const)(
    'enters blocked state and support guidance on %s',
    async code => {
      const facade = createFacade();
      facade.loginPassword = vi.fn().mockRejectedValue({ code });
      const service = new AuthSessionService(facade);

      const state = await service.loginPassword({
        email: 'blocked@example.com',
        password: 'pwd',
      });

      expect(state.session.status).toBe('blocked');
      expect(state.error?.code).toBe(code);
      expect(state.guidance.action).toBe('contact_support');
      expect(state.profile).toBeNull();
    }
  );

  it('clears server capabilities when session refresh is revoked', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    useSettingsStore.setState({
      aiAvailableProviders: ['ollama'],
      aiServerManagedProviders: ['ollama'],
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: null,
      },
      ollamaServerBaseUrl: 'http://server-ollama:11434',
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        stt: ['tencent-asr'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        stt: ['tencent-asr'],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'server',
        },
        stt: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.stt,
          'tencent-asr': 'server',
        },
      },
      sttLastValidatedAt: {
        ...DEFAULT_SETTINGS.sttLastValidatedAt,
        'tencent-asr': null,
      },
    });
    setTestCapabilityRoute({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'server',
      modelId: 'llama3.1',
    });
    setTestCapabilityRoute({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'server',
    });
    facade.refreshSession = vi.fn().mockRejectedValue({
      code: 'session_revoked',
    });

    await service.refreshSession();
    const settings = useSettingsStore.getState();

    expect(settings.aiServerManagedProviders).toEqual([]);
    expect(settings.ollamaServerBaseUrl).toBe('');
    expect(settings.providerSourceByDomain.stt['tencent-asr']).toBeUndefined();
    expect(settings.capabilitySelectionByDomain.ai).toBeUndefined();
    expect(settings.capabilitySelectionByDomain.stt).toBeUndefined();
    // 中文：没有已验证 BYOK Binding 时，登出后不能把 Server-only Provider 留作可用能力。
    expect(settings.aiAvailableProviders).not.toContain('ollama');
    expect(settings.providerHealthByDomain.ai.ollama).toBeUndefined();
    // tencent-asr with server source and no BYOK credentials should be removed completely
    expect(settings.availableProvidersByDomain.stt).not.toContain(
      'tencent-asr'
    );
  });

  it('emits rate_limited notification from auth errors', async () => {
    const facade = createFacade();
    facade.refreshSession = vi.fn().mockRejectedValue({
      code: 'rate_limited',
    });
    const notificationCenter = new NotificationCenter();
    const service = new AuthSessionService(facade, notificationCenter);

    await service.refreshSession();

    const notifications = notificationCenter.getState().messages;
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toEqual(
      expect.objectContaining({
        code: 'rate_limited',
        level: 'warning',
        message: expect.stringContaining('rate limit'),
      })
    );
  });
});
