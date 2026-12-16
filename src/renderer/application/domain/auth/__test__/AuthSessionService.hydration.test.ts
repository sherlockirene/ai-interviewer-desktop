import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createAuthSessionFacade as createFacade,
  getTestSelectedCapabilityBinding,
  resetSettingsBeforeEach,
} from './AuthSessionService.test-utils';
import { AuthSessionService } from '../AuthSessionService';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

resetSettingsBeforeEach();

describe('AuthSessionService - hydration', () => {
  it('hydrates anonymous session without profile fetch', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);

    const snapshot = await service.hydrateSession();

    expect(snapshot.session.status).toBe('anonymous');
    expect(facade.getSessionSnapshot).toHaveBeenCalledOnce();
    expect(facade.getProfile).not.toHaveBeenCalled();
    expect(facade.getProviderCatalog).not.toHaveBeenCalled();
  });

  it('normalizes stale server sources when hydrating anonymous session', async () => {
    useSettingsStore.setState({
      aiAvailableProviders: ['ollama'],
      aiServerManagedProviders: ['ollama'],
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: Date.now(),
      },
      sttLastValidatedAt: {
        ...DEFAULT_SETTINGS.sttLastValidatedAt,
        'tencent-asr': Date.now(),
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        stt: ['tencent-asr'],
        embedding: ['ollama'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        ai: ['ollama'],
        stt: ['tencent-asr'],
        embedding: ['ollama'],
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
        embedding: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.embedding,
          ollama: 'server',
        },
      },
      lastValidatedAtByDomain: {
        ...DEFAULT_SETTINGS.lastValidatedAtByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.lastValidatedAtByDomain.embedding,
          ollama: Date.now(),
        },
      },
    });
    const facade = createFacade();
    const service = new AuthSessionService(facade);

    const snapshot = await service.hydrateSession();

    expect(snapshot.session.status).toBe('anonymous');
    const settings = useSettingsStore.getState();
    expect(settings.aiServerManagedProviders).toEqual([]);
    expect(settings.serverManagedProvidersByDomain.ai).toEqual([]);
    expect(settings.serverManagedProvidersByDomain.stt).toEqual([]);
    expect(settings.serverManagedProvidersByDomain.embedding).toEqual([]);
    expect(settings.aiAvailableProviders).not.toContain('ollama');
    expect(settings.capabilitySelectionByDomain.ai).toBeUndefined();
    expect(settings.availableProvidersByDomain.stt).not.toContain(
      'tencent-asr'
    );
    expect(settings.availableProvidersByDomain.embedding).not.toContain(
      'ollama'
    );
    expect(settings.providerSourceByDomain.ai.ollama).toBeUndefined();
    expect(settings.providerSourceByDomain.stt['tencent-asr']).toBeUndefined();
    expect(settings.providerSourceByDomain.embedding.ollama).toBeUndefined();
  });

  it('removes stale tencent-asr byok flag without credentials on anonymous hydrate', async () => {
    useSettingsStore.setState({
      sttLastValidatedAt: {
        ...DEFAULT_SETTINGS.sttLastValidatedAt,
        'tencent-asr': Date.now(),
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        stt: ['macos', 'tencent-asr'],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        stt: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.stt,
          'tencent-asr': 'byok',
        },
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        stt: ['tencent-asr'],
      },
      tencentAsrSecretId: '',
      tencentAsrSecretKey: '',
    });
    const facade = createFacade();
    const service = new AuthSessionService(facade);

    const snapshot = await service.hydrateSession();

    expect(snapshot.session.status).toBe('anonymous');
    const settings = useSettingsStore.getState();
    expect(settings.availableProvidersByDomain.stt).toEqual(['macos']);
    // 中文：清理无效 Tencent BYOK 后，默认 macOS 本地 STT 路由仍应保持有效。
    expect(getTestSelectedCapabilityBinding('stt')).toMatchObject({
      providerId: 'macos',
      source: 'local',
    });
    expect(settings.providerSourceByDomain.stt['tencent-asr']).toBeUndefined();
    expect(settings.serverManagedProvidersByDomain.stt).toEqual([]);
  });

  it('keeps ai provider when domain source is byok even if legacy source is stale', async () => {
    useSettingsStore.setState({
      aiAvailableProviders: ['ollama'],
      aiServerManagedProviders: ['ollama'],
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'byok',
        },
      },
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: Date.now(),
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        ai: ['ollama'],
      },
    });
    const facade = createFacade();
    const service = new AuthSessionService(facade);

    const snapshot = await service.hydrateSession();

    expect(snapshot.session.status).toBe('anonymous');
    const settings = useSettingsStore.getState();
    expect(settings.aiAvailableProviders).toContain('ollama');
  });
});
