import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createAuthSessionFacade as createFacade,
  getTestSelectedCapabilityBinding,
  resetSettingsBeforeEach,
  setTestCapabilityRoute,
} from './AuthSessionService.test-utils';
import { AuthSessionService } from '../AuthSessionService';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';

resetSettingsBeforeEach();

describe('AuthSessionService - modelRefresh', () => {
  it('refreshes byok models on login and keeps selection when previous model is still available', async () => {
    const facade = createFacade();
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: [],
    });
    useSettingsStore.setState(state => ({
      ...state,
      /** 中文：正式 BYOK Binding 引用的凭据档案必须是当前活动档案。 */
      byokActiveProfileId: 'test-profile',
      aiAvailableProviders: ['openai'],
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: {
          ...state.providerSourceByDomain.ai,
          openai: 'byok',
        },
      },
      aiLastValidatedAt: {
        ...state.aiLastValidatedAt,
        openai: 1_700_000_000_000,
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...state.selectedModelByDomain.ai,
          openai: 'gpt-4o-mini',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        openai: {
          ...state.providerConfigs.openai,
          model: 'gpt-4o-mini',
        },
      },
    }));
    setTestCapabilityRoute({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      modelId: 'gpt-4o-mini',
    });
    const listProviderModels = vi
      .fn()
      .mockResolvedValue({
        ok: true,
        /** 中文：模型目录按能力域返回，不再使用旧的扁平 models 字段。 */
        modelCatalogsByDomain: { ai: ['gpt-4o-mini', 'gpt-4.1'] },
      });
    const resolveByokApiKey = vi.fn().mockResolvedValue('sk-test');
    const service = new AuthSessionService(
      facade,
      undefined,
      undefined,
      {
        listProviderModels,
        resolveByokApiKey,
      }
    );

    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    const settings = useSettingsStore.getState();

    expect(listProviderModels).toHaveBeenCalledWith('openai', {
      providerConfigs: {
        openai: expect.objectContaining({
          apiKey: 'sk-test',
          model: 'gpt-4o-mini',
        }),
      },
    });
    // 中文：目录断言必须绑定到本次正式路由冻结的凭据身份。
    const credentialKey = createCapabilityCredentialKey({
      secretsProfileId: 'test-profile',
      credentialId: 'openai-test-key',
    });
    expect(settings.capabilityModelCatalogs.ai?.openai?.byok?.[credentialKey]).toEqual([
      'gpt-4o-mini',
      'gpt-4.1',
    ]);
    expect(getTestSelectedCapabilityBinding('ai')?.providerId).toBe('openai');
    expect(settings.selectedModelByDomain.ai.openai).toBe('gpt-4o-mini');
  });

  it('deactivates byok provider when selected/default model is absent from refreshed model list', async () => {
    const facade = createFacade();
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: [],
    });
    useSettingsStore.setState(state => ({
      ...state,
      /** 中文：正式 BYOK Binding 引用的凭据档案必须是当前活动档案。 */
      byokActiveProfileId: 'test-profile',
      aiAvailableProviders: ['openai'],
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: {
          ...state.providerSourceByDomain.ai,
          openai: 'byok',
        },
      },
      aiLastValidatedAt: {
        ...state.aiLastValidatedAt,
        openai: 1_700_000_000_000,
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...state.selectedModelByDomain.ai,
          openai: 'missing-model',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        openai: {
          ...state.providerConfigs.openai,
          model: 'missing-model',
        },
      },
    }));
    setTestCapabilityRoute({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      modelId: 'missing-model',
    });
    const listProviderModels = vi
      .fn()
      .mockResolvedValue({
        ok: true,
        /** 中文：模型目录按能力域返回，验证成功但旧模型不在目录中。 */
        modelCatalogsByDomain: { ai: ['gpt-4.1'] },
      });
    const resolveByokApiKey = vi.fn().mockResolvedValue('sk-test');
    const service = new AuthSessionService(
      facade,
      undefined,
      undefined,
      {
        listProviderModels,
        resolveByokApiKey,
      }
    );

    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    const settings = useSettingsStore.getState();

    // 中文：即使所选模型失效，目录仍归属于原冻结凭据，不与其他凭据共享。
    const credentialKey = createCapabilityCredentialKey({
      secretsProfileId: 'test-profile',
      credentialId: 'openai-test-key',
    });
    expect(settings.capabilityModelCatalogs.ai?.openai?.byok?.[credentialKey]).toEqual([
      'gpt-4.1',
    ]);
    expect(settings.selectedModelByDomain.ai.openai).toBe('missing-model');
    expect(getTestSelectedCapabilityBinding('ai')?.providerId).toBe('openai');
    expect(settings.providerHealthByDomain.ai.openai).toMatchObject({
      status: 'invalid',
      code: 'model_unavailable',
    });
  });
});
