import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createAuthSessionFacade as createFacade,
  resetSettingsBeforeEach,
  setTestCapabilityRoute,
} from './AuthSessionService.test-utils';
import { AuthSessionService } from '../AuthSessionService';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

resetSettingsBeforeEach();

describe('AuthSessionService - logout', () => {
  it('keeps a newer login when an older logout resolves later', async () => {
    const facade = createFacade();
    let finish!: (result: { ok: true }) => void;
    vi.mocked(facade.logout).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    vi.mocked(facade.loginPassword).mockResolvedValueOnce({ status: 'authenticated', userId: 'a', sessionId: 'sa', deviceId: null, accessTokenExpiresAt: null, lastAuthAt: 1 })
      .mockResolvedValueOnce({ status: 'authenticated', userId: 'b', sessionId: 'sb', deviceId: null, accessTokenExpiresAt: null, lastAuthAt: 2 });
    const service = new AuthSessionService(facade);
    await service.loginPassword({ email: 'a@example.com', password: 'fixture' });
    const logout = service.logout();
    await service.loginPassword({ email: 'b@example.com', password: 'fixture' });
    finish({ ok: true });
    await logout;
    expect(service.getState().session).toMatchObject({ status: 'authenticated', userId: 'b' });
  });

  it('clears session state after logout', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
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
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });

    const state = await service.logout();

    expect(state.session.status).toBe('anonymous');
    expect(state.profile).toBeNull();
    expect(facade.logout).toHaveBeenCalledOnce();
    expect(state.guidance.action).toBe('none');
    const settings = useSettingsStore.getState();
    expect(settings.aiServerManagedProviders).toEqual([]);
    expect(settings.aiServerDualChannelPricingProviders).toEqual([]);
    expect(settings.ollamaServerBaseUrl).toBe('');
    expect(settings.providerSourceByDomain.ai.ollama).toBeUndefined();
    expect(settings.providerSourceByDomain.stt['tencent-asr']).toBeUndefined();
    // 中文：只有 Server Binding 且登出后不可用时，不能伪装成 BYOK 能力继续展示。
    expect(settings.aiAvailableProviders).not.toContain('ollama');
    // 中文：Server 路由失效后清除正式选择，不从 Provider/source 镜像重建。
    expect(settings.capabilitySelectionByDomain.ai).toBeUndefined();
    expect(settings.capabilitySelectionByDomain.stt).toBeUndefined();
    // tencent-asr with server source and no BYOK credentials should be removed completely
    expect(settings.availableProvidersByDomain.stt).not.toContain(
      'tencent-asr'
    );
  });

  it('removes embedding server provider after logout when it was server-selected', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    useSettingsStore.setState({
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        embedding: ['aliyun'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        embedding: ['aliyun'],
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.embedding,
          aliyun: 'text-embedding-v4',
        },
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.embedding,
          aliyun: 'server',
        },
      },
      lastValidatedAtByDomain: {
        ...DEFAULT_SETTINGS.lastValidatedAtByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.lastValidatedAtByDomain.embedding,
          aliyun: 1_700_000_000_000,
        },
      },
    });
    setTestCapabilityRoute({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'server',
      modelId: 'text-embedding-v4',
    });

    await service.logout();

    const settings = useSettingsStore.getState();
    expect(settings.serverManagedProvidersByDomain.embedding).toEqual([]);
    expect(settings.availableProvidersByDomain.embedding).not.toContain(
      'aliyun'
    );
    expect(settings.capabilitySelectionByDomain.embedding).toBeUndefined();
    expect(settings.selectedModelByDomain.embedding.aliyun).toBe(
      'text-embedding-v4'
    );
  });
});
