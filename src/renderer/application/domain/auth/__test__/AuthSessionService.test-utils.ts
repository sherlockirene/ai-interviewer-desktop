import { beforeEach, vi } from 'vitest';
import type { AiCapabilityAvailabilitySnapshot } from 'shared/ai/capabilityAvailability';
import type { AuthFacade } from 'renderer/facade/domain/AuthFacade';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  createCapabilityBinding,
  type CapabilityBinding,
  type CapabilityDomain,
  type CapabilitySource,
} from 'shared/capabilities/capabilitySelection';

export function createAuthSessionFacade(): AuthFacade {
  return {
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
    clearSession: vi.fn().mockResolvedValue(undefined),
  } as unknown as AuthFacade;
}

export function resetSettingsBeforeEach() {
  beforeEach(() => {
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
    });
    if (typeof window !== 'undefined') {
      const app = window.App as unknown as {
        /** 中文：测试用 Preload 能力快照入口。 */
        capabilities?: {
          getSnapshot: () => AiCapabilityAvailabilitySnapshot;
        };
      };
      app.capabilities = undefined;
    }
  });
}

/** 中文：为账户同步测试注入本次应用实例实际注册的 STT Service。 */
export function setRuntimeSttServiceKeys(
  /** 中文：Preload Registry 已注册的 Provider:Service 复合键。 */
  sttServiceKeys: readonly string[]
): void {
  if (typeof window === 'undefined') {
    vi.stubGlobal('window', { App: {} });
  }
  const app = window.App as unknown as {
    /** 中文：测试用 Preload 能力快照入口。 */
    capabilities?: {
      getSnapshot: () => AiCapabilityAvailabilitySnapshot;
    };
  };
  app.capabilities = {
    getSnapshot: () => ({
      providersByDomain: {
        ai: [],
        embedding: [],
        ocr: [],
      },
      sttServiceKeys: [...sttServiceKeys],
    }),
  };
}

/** 中文：在账户同步测试中通过正式 Store 动作冻结一条能力路由。 */
export function setTestCapabilityRoute(input: {
  /** 中文：本次测试覆盖的能力域。 */
  domain: CapabilityDomain;
  /** 中文：正式路由中冻结的 Provider 标识。 */
  providerId: string;
  /** 中文：正式路由中冻结的具体 Service 标识。 */
  serviceId: string;
  /** 中文：正式路由中冻结的能力来源。 */
  source: CapabilitySource;
  /** 中文：模型型能力冻结的模型标识。 */
  modelId?: string;
  /** 中文：BYOK Binding 引用的安全凭据档案。 */
  secretsProfileId?: string;
  /** 中文：BYOK Binding 引用的安全凭据 ID。 */
  credentialId?: string;
}): CapabilityBinding {
  const binding = createCapabilityBinding({
    ...input,
    ...(input.source === 'byok'
      ? {
          secretsProfileId: input.secretsProfileId ?? 'test-profile',
          credentialId: input.credentialId ?? `${input.providerId}-test-key`,
        }
      : {}),
    validation: 'valid',
  });
  useSettingsStore.getState().setCapabilityRoute(binding);
  return binding;
}

/** 中文：读取测试中正式 Selection 当前引用的 Binding，不读取旧 Provider 镜像。 */
export function getTestSelectedCapabilityBinding(
  /** 中文：需要检查活动路由的能力域。 */
  domain: CapabilityDomain
): CapabilityBinding | undefined {
  const settings = useSettingsStore.getState();
  const selection = settings.capabilitySelectionByDomain[domain];
  return selection
    ? settings.capabilityBindingsById[selection.bindingId]
    : undefined;
}
