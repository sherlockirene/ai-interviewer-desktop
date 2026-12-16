// Unit tests for auth runtime singleton wiring and startup hydrate behavior.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import type { AuthSessionService } from 'renderer/application/domain/auth/AuthSessionService';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { getNotificationRuntime } from '../bootstrap/notificationRuntime';

const initialSettings = useSettingsStore.getState();

const createRuntimeAuthFacadeMock = vi.fn();

vi.mock('../factories/runtimeHelpers', () => ({
  createRuntimeAuthFacade: () => createRuntimeAuthFacadeMock(),
  getWindowLogger: () => undefined,
}));

const waitForAuthToSettle = async (_service: AuthSessionService): Promise<void> => {
  const runtime = await import('../bootstrap/authRuntime');
  await runtime.waitForAuthStartupHydration();
};

const createFacade = () => ({
  loginPassword: vi.fn(),
  refreshSession: vi.fn(),
  logout: vi.fn(),
  getProfile: vi.fn().mockResolvedValue({
    userId: 'user_1',
    email: 'demo@example.com',
    planId: 'pro',
    isBanned: false,
    bannedAt: null,
    banReason: null,
    balance: 20,
    recentLedger: [],
  }),
  getProviderCatalog: vi.fn().mockResolvedValue({
    sttProviders: ['tencent-asr'],
    aiProviders: ['ollama'],
  }),
  getSessionSnapshot: vi.fn().mockResolvedValue({
    status: 'anonymous',
    userId: null,
    sessionId: null,
    deviceId: null,
    accessTokenExpiresAt: null,
    lastAuthAt: null,
  }),
  clearSession: vi.fn(),
});

const setInvalidSelectedServerAiRoute = () => {
  const binding = createCapabilityBinding({
    domain: 'ai',
    providerId: 'aliyun',
    serviceId: 'llm',
    source: 'server',
    modelId: 'qwen-plus',
    validation: 'invalid',
    validationReason: 'provider_unavailable',
  });
  useSettingsStore.setState({
    capabilityBindingsById: { [binding.bindingId]: binding },
    capabilitySelectionByDomain: {
      ...initialSettings.capabilitySelectionByDomain,
      ai: {
        domain: 'ai',
        bindingId: binding.bindingId,
        modelId: 'qwen-plus',
      },
    },
    capabilityModelCatalogs: {},
    providerHealthByDomain: {
      ai: {},
      embedding: {},
      stt: {},
      tts: {},
      ocr: {},
    },
  });
};

describe('authRuntime', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    useSettingsStore.setState(initialSettings, true);
    const module = await import('../bootstrap/authRuntime');
    module.resetAuthRuntimeForStories();
  });

  it('waits for credential and settings hydration before starting auth cleanup', async () => {
    const credentialRuntime = await import('../bootstrap/capabilityCredentialBindingRuntime');
    let finish!: () => void;
    const initialize = vi.spyOn(credentialRuntime, 'initializeCapabilityCredentialRuntime').mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    const facade = createFacade();
    createRuntimeAuthFacadeMock.mockReturnValueOnce(facade);
    const module = await import('../bootstrap/authRuntime');
    const runtime = module.getAuthRuntime();
    expect(facade.getSessionSnapshot).not.toHaveBeenCalled();
    const settled = waitForAuthToSettle(runtime.service);
    finish();
    await settled;
    expect(facade.getSessionSnapshot).toHaveBeenCalledOnce();
    initialize.mockRestore();
  });

  it('preserves an Ollama selection restored after auth runtime creation', async () => {
    const credentialRuntime = await import('../bootstrap/capabilityCredentialBindingRuntime');
    let finish!: () => void;
    const initialize = vi.spyOn(credentialRuntime, 'initializeCapabilityCredentialRuntime').mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    const facade = createFacade();
    createRuntimeAuthFacadeMock.mockReturnValueOnce(facade);
    const module = await import('../bootstrap/authRuntime');
    const runtime = module.getAuthRuntime();
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'default', credentialId: 'ollama-key', modelId: 'gemma3:4b', validation: 'invalid', validationReason: 'service_unreachable' });
    useSettingsStore.setState({ capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByDomain: { ...initialSettings.capabilitySelectionByDomain, ai: { domain: 'ai', bindingId: binding.bindingId } }, aiAvailableProviders: ['ollama', 'deepseek'] });
    finish();
    await waitForAuthToSettle(runtime.service);
    expect(useSettingsStore.getState().capabilitySelectionByDomain.ai?.bindingId).toBe(binding.bindingId);
    initialize.mockRestore();
  });

  it('returns a singleton runtime and hydrates session once on startup', async () => {
    const facade = createFacade();
    createRuntimeAuthFacadeMock.mockReturnValueOnce(facade);
    const module = await import('../bootstrap/authRuntime');

    const first = module.getAuthRuntime();
    const second = module.getAuthRuntime();
    await waitForAuthToSettle(first.service);

    expect(first).toBe(second);
    expect(createRuntimeAuthFacadeMock).toHaveBeenCalledTimes(1);
    expect(facade.getSessionSnapshot).toHaveBeenCalledTimes(1);
  });

  it('recreates runtime after reset and hydrates again', async () => {
    const facadeA = createFacade();
    const facadeB = createFacade();
    createRuntimeAuthFacadeMock
      .mockReturnValueOnce(facadeA)
      .mockReturnValueOnce(facadeB);
    const module = await import('../bootstrap/authRuntime');

    const first = module.getAuthRuntime();
    await waitForAuthToSettle(first.service);
    module.resetAuthRuntimeForStories();
    const second = module.getAuthRuntime();
    await waitForAuthToSettle(second.service);

    expect(first).not.toBe(second);
    expect(createRuntimeAuthFacadeMock).toHaveBeenCalledTimes(2);
    expect(facadeA.getSessionSnapshot).toHaveBeenCalledTimes(1);
    expect(facadeB.getSessionSnapshot).toHaveBeenCalledTimes(1);
  });

  it('pulls provider catalog on startup when snapshot is authenticated', async () => {
    const facade = createFacade();
    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    createRuntimeAuthFacadeMock.mockReturnValueOnce(facade);
    const module = await import('../bootstrap/authRuntime');

    const runtime = module.getAuthRuntime();
    await waitForAuthToSettle(runtime.service);

    expect(facade.getSessionSnapshot).toHaveBeenCalledTimes(1);
    expect(facade.getProviderCatalog).toHaveBeenCalledTimes(1);
  });

  it('过期登录清理旧 Server 路由时只保留认证通知，不记录 Server 能力误报', async () => {
    setInvalidSelectedServerAiRoute();
    const facade = createFacade();
    facade.getSessionSnapshot = vi
      .fn()
      .mockRejectedValue({ code: 'token_expired' });
    createRuntimeAuthFacadeMock.mockReturnValueOnce(facade);
    const module = await import('../bootstrap/authRuntime');

    const runtime = module.getAuthRuntime();
    await waitForAuthToSettle(runtime.service);

    const messages = getNotificationRuntime().center.getState().messages;
    expect(messages.map(message => message.code)).toEqual(
      expect.arrayContaining(['session_invalid'])
    );
    expect(
      messages.some(message => message.capabilityContext?.source === 'server')
    ).toBe(false);
    expect(
      getNotificationRuntime()
        .center.getState()
        .history.some(record => record.capabilityContext?.source === 'server')
    ).toBe(false);
  });

  it('认证完成后仍会报告当前 Server 能力的真实失效', async () => {
    setInvalidSelectedServerAiRoute();
    const facade = createFacade();
    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: [],
      aiProviders: ['aliyun'],
      aiProviderConfigs: { aliyun: { allowedModels: ['qwen-plus'] } },
    });
    createRuntimeAuthFacadeMock.mockReturnValueOnce(facade);
    const module = await import('../bootstrap/authRuntime');

    const runtime = module.getAuthRuntime();
    await waitForAuthToSettle(runtime.service);

    expect(
      getNotificationRuntime()
        .center.getState()
        .messages.some(message => message.capabilityContext?.source === 'server')
    ).toBe(true);
  });
});
