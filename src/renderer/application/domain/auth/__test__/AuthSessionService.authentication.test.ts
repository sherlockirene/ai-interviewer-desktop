import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createAuthSessionFacade as createFacade,
  resetSettingsBeforeEach,
  setRuntimeSttServiceKeys,
} from './AuthSessionService.test-utils';
import { AuthSessionService } from '../AuthSessionService';

resetSettingsBeforeEach();

describe('AuthSessionService - authentication', () => {
  it('hydrates authenticated session and synchronizes profile', async () => {
    const facade = createFacade();
    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    const service = new AuthSessionService(facade);

    const snapshot = await service.hydrateSession();

    expect(snapshot.session.status).toBe('authenticated');
    expect(snapshot.profile?.email).toBe('demo@example.com');
    expect(facade.getProfile).toHaveBeenCalledOnce();
    expect(facade.getProviderCatalog).toHaveBeenCalledOnce();
  });

  it('logs provider sync summary on settled auth tasks', async () => {
    const facade = createFacade();
    /** 中文：本测试只模拟随包 macOS STT，Server 目录再提供一个 Tencent Provider。 */
    setRuntimeSttServiceKeys(['macos:macos-native']);
    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: ['aliyun'],
      aiProviderConfigs: {
        aliyun: {
          url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          dualChannelPricing: true,
          allowedModels: ['qwen-flash'],
          defaultModel: 'qwen-flash',
          reservePolicy: {
            defaultOutputTokens: 600,
            modelOutputTokens: { 'qwen-flash': 600 },
          },
        },
      },
    });
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
      child: vi.fn(),
    } as unknown as import('lib/logger/Logger').Logger;
    const service = new AuthSessionService(facade, undefined, logger);

    await service.hydrateSession();

    expect(logger.info).toHaveBeenCalledWith(
      '[auth-session] run task settled',
      expect.objectContaining({
        task: 'hydrate',
        nextStatus: 'authenticated',
        aiAvailableProviders: 1,
        aiServerManagedProviders: 1,
        availableSttProviders: 2,
      })
    );
  });

  it('publishes busy-to-ready transitions while logging in', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
    const listener = vi.fn();
    service.subscribe(listener);

    const state = await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });

    expect(state.session.status).toBe('authenticated');
    expect(state.profile?.email).toBe('demo@example.com');
    expect(listener).toHaveBeenCalled();
    expect(facade.loginPassword).toHaveBeenCalledWith({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    expect(facade.getProfile).toHaveBeenCalledOnce();
    expect(facade.getProviderCatalog).toHaveBeenCalledOnce();
  });

  it('keeps login successful when provider catalog sync fails', async () => {
    const facade = createFacade();
    facade.getProviderCatalog = vi.fn().mockRejectedValue({
      code: 'network_error',
    });
    const service = new AuthSessionService(facade);

    const state = await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });

    expect(state.session.status).toBe('authenticated');
    expect(state.profile?.email).toBe('demo@example.com');
    expect(facade.getProfile).toHaveBeenCalledOnce();
    expect(facade.getProviderCatalog).toHaveBeenCalledOnce();
    expect(state.error).toBeNull();
  });

  it('still attempts provider catalog sync when profile fetch fails', async () => {
    const facade = createFacade();
    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    facade.getProfile = vi.fn().mockRejectedValue({
      code: 'network_error',
    });
    const service = new AuthSessionService(facade);

    const state = await service.hydrateSession();

    expect(state.error?.code).toBe('network_error');
    expect(facade.getProviderCatalog).toHaveBeenCalledOnce();
  });

  it('refreshes profile after successful token refresh', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    facade.getProfile = vi.fn().mockResolvedValue({
      userId: 'user_1',
      email: 'demo+refreshed@example.com',
      planId: 'pro',
      isBanned: false,
      bannedAt: null,
      banReason: null,
      balance: 21,
      recentLedger: [],
    });
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: ['ollama'],
    });

    const state = await service.refreshSession();

    expect(state.session.status).toBe('authenticated');
    expect(state.profile?.email).toBe('demo+refreshed@example.com');
    expect(facade.getProfile).toHaveBeenCalledOnce();
    expect(facade.getProviderCatalog).toHaveBeenCalledWith({
      force: true,
      reason: 'refresh',
    });
  });

  it('loads profile through facade and exposes it in state', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);

    const state = await service.loadProfile();

    expect(state.profile?.email).toBe('demo@example.com');
    expect(facade.getProfile).toHaveBeenCalledOnce();
    expect(state.guidance.action).toBe('none');
  });
});
