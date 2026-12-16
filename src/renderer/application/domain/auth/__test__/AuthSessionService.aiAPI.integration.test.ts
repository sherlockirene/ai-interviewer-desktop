// Integration-style test for provider catalog sync flowing into preload AI reserve behavior.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import type { AuthFacade } from 'renderer/facade/domain/AuthFacade';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createAiAPIWithRuntimeProvider } from 'preload/ai/__test__/aiApiTestHarness';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { AiProviderRequest, AiRawResultDelta } from 'lib/ai/types';
import { AuthSessionService } from '../AuthSessionService';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

let invokeMock: ReturnType<typeof vi.fn>;

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

const createFacade = (): AuthFacade => ({
  loginPassword: vi.fn().mockResolvedValue({
    status: 'authenticated',
    userId: 'user_1',
    sessionId: 'session_1',
    deviceId: 'device_1',
    accessTokenExpiresAt: 1_700_000_000_000,
    lastAuthAt: 1_699_999_000_000,
  }),
  refreshSession: vi.fn().mockResolvedValue({
    status: 'authenticated',
    userId: 'user_1',
    sessionId: 'session_1',
    deviceId: 'device_1',
    accessTokenExpiresAt: 1_700_100_000_000,
    lastAuthAt: 1_700_000_000_000,
  }),
  logout: vi.fn().mockResolvedValue({ ok: true }),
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
    aiProviders: ['aliyun'],
    aiProviderConfigs: {
      aliyun: {
        url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        defaultModel: 'qwen-flash',
        allowedModels: ['qwen-flash', 'qwen3.5-flash'],
        reserveEstimate: {
          defaultAmount: 768,
          modelAmounts: {
            'qwen-flash': 512,
          },
        },
        reservePolicy: {
          defaultOutputTokens: 800,
          modelOutputTokens: {
            'qwen-flash': 600,
          },
        },
        dualChannelPricing: true,
      },
    },
  }),
  getSessionSnapshot: vi.fn().mockResolvedValue({
    status: 'anonymous',
    userId: null,
    sessionId: null,
    deviceId: null,
    accessTokenExpiresAt: null,
    lastAuthAt: null,
  }),
  clearSession: vi.fn().mockResolvedValue(undefined),
  getSavedCredentials: vi.fn().mockResolvedValue(null),
  getRecentCredentials: vi.fn().mockResolvedValue([]),
});

const createAuthenticatedStore = () => {
  const authStore = createAuthSessionStore();
  authStore.setAuthenticated({
    userId: 'user_1',
    sessionId: 'session_1',
    deviceId: 'device_1',
    accessToken: 'not-a-jwt',
    refreshToken: 'refresh-1',
    lastAuthAt: Date.now(),
  });
  return authStore;
};

describe('AuthSessionService -> aiAPI integration', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses synced dual-channel provider capability when aiAPI reserves server usage', async () => {
    invokeMock = vi.fn(async (channel: unknown, key: unknown) => {
      if (
        channel === SETTINGS_IPC_CHANNELS.getItem &&
        key === 'settings.v1'
      ) {
        return JSON.stringify({
          state: useSettingsStore.getState(),
          version: 1,
        });
      }
      if (channel === BYOK_SECRETS_IPC_CHANNELS.getLastUsedCredentialId) {
        return null;
      }
      if (channel === BYOK_SECRETS_IPC_CHANNELS.revealCredentialField) {
        return null;
      }
      return null;
    });

    const service = new AuthSessionService(createFacade());
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });

    /** 中文：集成请求前通过设置动作冻结当前阿里云 Server LLM 路由。 */
    useSettingsStore.getState().setCapabilityRoute(
      createCapabilityBinding({
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
        modelId: 'qwen-flash',
        validation: 'valid',
      })
    );

    const authStore = createAuthenticatedStore();
    let reserveBody: unknown = null;
    const fetchMock = vi.fn(async (url: unknown, init?: unknown) => {
      if (typeof url === 'string' && url.endsWith('/usage/reserve')) {
        reserveBody =
          init && typeof init === 'object' && 'body' in init
            ? (init as { body?: unknown }).body
            : null;
        return new Response(
          JSON.stringify({
            usageIntentId: 'intent-integration-1',
            traceId: 'trace-integration-1',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/authorize')) {
        return new Response(
          JSON.stringify({
            egressTicket: 'ticket-integration-1',
            nonce: 'nonce-integration-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'aliyun',
              method: 'POST',
              path: '/chat/completions',
              endpoint:
                'https://dashscope.aliyuncs.com/compatible-mode/v1',
              hash: 'hash-integration-1',
              providerType: 'LLM',
              providerId: 'aliyun',
              operation: 'generate_answer',
              requestDigest: 'digest-integration-1',
            },
            providerAuth: {
              delivery: 'headers',
              headers: {
                Authorization: 'Bearer st-token',
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/egress/report')) {
        return new Response(
          JSON.stringify({ accepted: true }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      if (typeof url === 'string' && url.endsWith('/usage/settle')) {
        return new Response(
          JSON.stringify({ settledAmount: 1, balance: 99 }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        );
      }
      return new Response('{}', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = {
      // Provider mock 只返回统一 transport 原始文本，不模拟业务答案字段。
      generate: vi.fn(async (_request: AiProviderRequest) => ({
        rawText: JSON.stringify({
          summary: 'Server',
          keyPoints: ['A'],
          explanation: 'B',
        }),
      })),
      generateStream: vi.fn(
        async (
          _request: AiProviderRequest,
          onDelta: (delta: AiRawResultDelta) => void
        ) => {
          const rawText = JSON.stringify({
            summary: 'Server',
            keyPoints: ['A'],
            explanation: 'B',
          });
          onDelta({ text: rawText });
          return { rawText };
        }
      ),
    };
    const { api } = createAiAPIWithRuntimeProvider(
      'aliyun',
      vi.fn().mockReturnValue(provider as never),
      { authStore }
    );
    await api.executeAiTask('Question?');

    const parsedReserveBody = JSON.parse(String(reserveBody)) as {
      reservedAmount?: number;
      estimatedInputTokens?: number;
      estimatedOutputTokens?: number;
    };

    expect(useSettingsStore.getState().aiServerDualChannelPricingProviders).toEqual(
      ['aliyun']
    );
    expect(parsedReserveBody.reservedAmount).toBeUndefined();
    expect(parsedReserveBody.estimatedInputTokens).toBeGreaterThan(0);
    expect(parsedReserveBody.estimatedOutputTokens).toBe(600);
  });
});
