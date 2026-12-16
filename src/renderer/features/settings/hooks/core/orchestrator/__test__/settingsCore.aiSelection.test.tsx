// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsCoreAiSelection } from '../settingsCore.aiSelection';
import { getNotificationRuntime, resetNotificationRuntimeForStories } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import type { useSettingCoreCapabilityBindings } from '../settingsCore.capabilityBindings';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import {
  BUILTIN_AI_PROVIDER_IDS,
  resolveBuiltinAiProviderManifest,
} from 'shared/providers';

type CapabilityBindingsInput = Parameters<
  typeof useSettingCoreCapabilityBindings
>[0];
type UsesUnifiedProviderSourceMap =
  'providerSourceByDomain' extends keyof CapabilityBindingsInput ? true : false;
type AssertTrue<T extends true> = T;

/** 中文：能力绑定 owner 直接接收设置 Store 的能力域来源真相。 */
export type CapabilityBindingsConsumesSourceMap = AssertTrue<
  UsesUnifiedProviderSourceMap
>;

/** 中文：设置选择矩阵仅包含 Provider Manifest 明确声明支持的来源。 */
const SETTINGS_AI_ROUTE_CASES = BUILTIN_AI_PROVIDER_IDS.flatMap(
  /** 中文：对每张内置 Provider 卡生成它实际支持的来源用例。 */
  providerId => {
    const sourceCapabilities =
      resolveBuiltinAiProviderManifest(providerId)?.sourceCapabilities;
    return (['byok', 'server'] as const)
      .filter(
        /** 中文：不为 Manifest 明确禁止的来源构造伪能力卡测试。 */
        source => sourceCapabilities?.[source] === true
      )
      .map(
        /** 中文：当前返回值是一条设置页 Provider/source 选择用例。 */
        source => ({
          /** 中文：设置页卡片对应的内置 Provider。 */
          providerId,
          /** 中文：能力卡片当前明确显示并选择的来源。 */
          source,
          /** 中文：每个 Provider/source 使用单独模型，验证冻结值不串用。 */
          modelId: `${providerId}-${source}-settings-model`,
          /** 中文：BYOK 路由必须一起冻结安全凭据档案与凭据标识。 */
          ...(source === 'byok'
            ? {
                secretsProfileId: `profile-${providerId}`,
                credentialId: `credential-${providerId}`,
              }
            : {}),
        })
      );
  }
);

describe('useSettingsCoreAiSelection', () => {
  const roots: ReturnType<typeof createRoot>[] = [];

  afterEach(() => {
    resetNotificationRuntimeForStories();
    for (const root of roots.splice(0)) {
      act(() => root.unmount());
    }
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  });

  it('切回已经验证的模型时保留该绑定的验证状态', async () => {
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'default', credentialId: 'saved', modelId: 'chat', validation: 'valid' });
    useSettingsStore.setState({ ...DEFAULT_SETTINGS, byokActiveProfileId: 'default', availableProvidersByDomain: { ...DEFAULT_SETTINGS.availableProvidersByDomain, ai: ['ollama'] }, capabilityBindingsById: { [binding.bindingId]: binding }, selectedModelByDomain: { ...DEFAULT_SETTINGS.selectedModelByDomain, ai: { ollama: 'chat' } }, providerSourceByDomain: { ...DEFAULT_SETTINGS.providerSourceByDomain, ai: { ollama: 'byok' } } });
    let selection: ReturnType<typeof useSettingsCoreAiSelection> | undefined;
    const Host = () => { const state = useSettingsStore.getState(); selection = useSettingsCoreAiSelection({ activeAiProvider: null, activeAiSource: null, setCapabilityRoute: state.setCapabilityRoute, setProviderRuntimeConfigField: state.setProviderRuntimeConfigField, setDomainProviderHealth: state.setDomainProviderHealth, persistAiSelection: async () => undefined }); return null; };
    const root = createRoot(document.createElement('div')); roots.push(root);
    await act(async () => root.render(<Host />));
    await act(async () => selection?.handleAiProviderChange('ollama', { credentialId: 'saved' }));
    expect(useSettingsStore.getState().providerHealthByDomain.ai.ollama).toMatchObject({ status: 'valid', source: 'byok' });
  });

  it('点击完整失效路由后选中并保留异常，同时给出通知而非清空健康状态', async () => {
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'default', credentialId: 'saved', modelId: 'chat', validation: 'invalid', validationReason: 'service_unreachable' });
    useSettingsStore.setState({ ...DEFAULT_SETTINGS, availableProvidersByDomain: { ...DEFAULT_SETTINGS.availableProvidersByDomain, ai: ['ollama'] }, capabilityBindingsById: { [binding.bindingId]: binding }, selectedModelByDomain: { ...DEFAULT_SETTINGS.selectedModelByDomain, ai: { ollama: 'chat' } }, providerSourceByDomain: { ...DEFAULT_SETTINGS.providerSourceByDomain, ai: { ollama: 'byok' } } });
    let selection: ReturnType<typeof useSettingsCoreAiSelection> | undefined;
    const Host = () => {
      const state = useSettingsStore.getState();
      selection = useSettingsCoreAiSelection({ activeAiProvider: null, activeAiSource: null, setCapabilityRoute: state.setCapabilityRoute, setProviderRuntimeConfigField: state.setProviderRuntimeConfigField, setDomainProviderHealth: state.setDomainProviderHealth, persistAiSelection: async () => undefined });
      return null;
    };
    const root = createRoot(document.createElement('div')); roots.push(root);
    await act(async () => root.render(<Host />));
    await act(async () => selection?.handleAiProviderChange('ollama', { credentialId: 'saved' }));
    expect(useSettingsStore.getState().capabilitySelectionByDomain.ai?.bindingId).toBe(binding.bindingId);
    expect(useSettingsStore.getState().capabilityBindingsById[binding.bindingId].validation).toBe('invalid');
    expect(useSettingsStore.getState().providerHealthByDomain.ai.ollama?.code).toBe('service_unreachable');
    expect(getNotificationRuntime().center.getState().messages).toHaveLength(1);
  });

  it('reports an unavailable card without changing the AI selection', async () => {
    useSettingsStore.setState({ ...DEFAULT_SETTINGS, availableProvidersByDomain: { ...DEFAULT_SETTINGS.availableProvidersByDomain, ai: [] } });
    const center = getNotificationRuntime().center;
    const before = useSettingsStore.getState().capabilitySelectionByDomain.ai;
    let selection: ReturnType<typeof useSettingsCoreAiSelection> | undefined;
    const Host = () => {
      const state = useSettingsStore.getState();
      selection = useSettingsCoreAiSelection({ activeAiProvider: null, activeAiSource: null,
        setCapabilityRoute: state.setCapabilityRoute,
        setProviderRuntimeConfigField: state.setProviderRuntimeConfigField,
        setDomainProviderHealth: state.setDomainProviderHealth,
        persistAiSelection: async () => undefined });
      return null;
    };
    const root = createRoot(document.createElement('div'));
    roots.push(root);
    await act(async () => root.render(<Host />));
    await act(async () => selection?.handleAiProviderChange('aliyun', { credentialId: 'test', secretsProfileId: 'test' }));
    expect(center.getState().messages).toHaveLength(1);
    expect(center.getState().messages[0]?.action?.settingsTarget).toMatchObject({ domain: 'ai', providerId: 'aliyun' });
    expect(useSettingsStore.getState().capabilitySelectionByDomain.ai).toEqual(before);
    expect(useSettingsStore.getState().providerHealthByDomain.ai.aliyun).toMatchObject({
      status: 'invalid',
      code: 'validation_required',
    });
  });

  it('commits the selected server Provider and model as one formal route', async () => {
    useSettingsStore.setState(state => ({
      ...state,
      aiAvailableProviders: ['aliyun'],
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        ai: ['aliyun'],
      },
      serverManagedProvidersByDomain: {
        ...state.serverManagedProvidersByDomain,
        ai: ['aliyun'],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: { ...state.providerSourceByDomain.ai, aliyun: 'server' },
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: { ...state.selectedModelByDomain.ai, aliyun: 'qwen-plus' },
      },
    }));
    useSettingsStore
      .getState()
      .setCapabilityModelCatalog('ai', 'aliyun', 'server', ['qwen-plus']);

    const persistAiSelection = vi.fn(async () => undefined);
    const setCapabilityRoute = useSettingsStore.getState().setCapabilityRoute;
    let selection: ReturnType<typeof useSettingsCoreAiSelection> | undefined;
    const Host = () => {
      selection = useSettingsCoreAiSelection({
        /** 中文：初次渲染尚未激活 Provider。 */
        activeAiProvider: null,
        /** 中文：初次渲染尚未冻结来源。 */
        activeAiSource: null,
        /** 中文：测试正式路由原子写入 Store。 */
        setCapabilityRoute,
        /** 中文：测试兼容运行配置同步入口。 */
        setProviderRuntimeConfigField: vi.fn(),
        /** 中文：测试路由选择后的健康状态清理。 */
        setDomainProviderHealth: vi.fn(),
        /** 中文：测试账户记忆持久化入口。 */
        persistAiSelection,
        /** 中文：未注册模型探测的 Provider 不触发额外验证。 */
        modelValidationByProvider: {
          ollama: {
            validate: vi.fn(async () => ({ ok: true })),
            setErrorCode: vi.fn(),
          },
        },
      });
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });
    await act(async () => {
      await selection?.handleAiProviderChange('aliyun');
    });

    const settings = useSettingsStore.getState();
    const selected = settings.capabilitySelectionByDomain.ai;
    const binding = selected
      ? settings.capabilityBindingsById[selected.bindingId]
      : undefined;
    expect(binding).toMatchObject({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
    });
    expect(persistAiSelection).toHaveBeenCalledWith('aliyun');
  });

  it('uses the selected provider model-validation registration after a new BYOK route is committed', async () => {
    const credential = {
      secretsProfileId: 'ollama-profile',
      credentialId: 'ollama-credential',
    };
    useSettingsStore.setState(state => ({
      ...state,
      byokActiveProfileId: credential.secretsProfileId,
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        ai: ['ollama'],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: { ...state.providerSourceByDomain.ai, ollama: 'byok' },
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...state.selectedModelByDomain.ai,
          ollama: 'openbmb/minicpm5:latest',
        },
      },
    }));
    useSettingsStore.getState().setCapabilityModelCatalog(
      'ai',
      'ollama',
      'byok',
      ['openbmb/minicpm5:latest'],
      credential
    );

    const validate = vi.fn(async () => ({ ok: true }));
    const setErrorCode = vi.fn();
    let selection: ReturnType<typeof useSettingsCoreAiSelection> | undefined;
    const Host = () => {
      selection = useSettingsCoreAiSelection({
        activeAiProvider: null,
        activeAiSource: null,
        setCapabilityRoute: useSettingsStore.getState().setCapabilityRoute,
        setProviderRuntimeConfigField: vi.fn(),
        setDomainProviderHealth: vi.fn(),
        persistAiSelection: vi.fn(async () => undefined),
        modelValidationByProvider: {
          ollama: { validate, setErrorCode },
        },
      });
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });
    await act(async () => {
      await selection?.handleAiProviderChange('ollama', {
        allowNewlyValidatedByok: true,
        credentialId: credential.credentialId,
        secretsProfileId: credential.secretsProfileId,
        modelValidationConfigOverride: {
          apiKey: 'ollama-test-key',
          baseUrl: 'http://127.0.0.1:11435',
        },
      });
    });

    expect(validate).toHaveBeenCalledWith('openbmb/minicpm5:latest', {
      configOverride: {
        apiKey: 'ollama-test-key',
        baseUrl: 'http://127.0.0.1:11435',
      },
    });
    expect(setErrorCode).toHaveBeenCalledWith(null);
  });

  it.each(SETTINGS_AI_ROUTE_CASES)(
    '设置页选择 $providerId/$source 后原子冻结对应来源、凭据和模型',
    /** 中文：本次用例包含来自 Manifest 的 Provider/source 和模型/凭据。 */
    async routeCase => {
      const providerIds = [
        ...new Set(SETTINGS_AI_ROUTE_CASES.map(item => item.providerId)),
      ];
      const serverProviderIds = [
        ...new Set(
          SETTINGS_AI_ROUTE_CASES
            .filter(item => item.source === 'server')
            .map(item => item.providerId)
        ),
      ];
      useSettingsStore.setState(state => ({
        ...state,
        byokActiveProfileId:
          'secretsProfileId' in routeCase
            ? routeCase.secretsProfileId
            : state.byokActiveProfileId,
        availableProvidersByDomain: {
          ...state.availableProvidersByDomain,
          ai: providerIds,
        },
        serverManagedProvidersByDomain: {
          ...state.serverManagedProvidersByDomain,
          ai: serverProviderIds,
        },
        providerSourceByDomain: {
          ...state.providerSourceByDomain,
          ai: {
            ...state.providerSourceByDomain.ai,
            [routeCase.providerId]: routeCase.source,
          },
        },
        selectedModelByDomain: {
          ...state.selectedModelByDomain,
          ai: {
            ...state.selectedModelByDomain.ai,
            [routeCase.providerId]: routeCase.modelId,
          },
        },
        providerConfigs: {
          ...state.providerConfigs,
          [routeCase.providerId]: {
            ...state.providerConfigs[routeCase.providerId],
            model: routeCase.modelId,
          },
        },
      }));
      useSettingsStore.getState().setCapabilityModelCatalog(
        'ai',
        routeCase.providerId,
        routeCase.source,
        [routeCase.modelId],
        'credentialId' in routeCase &&
        routeCase.credentialId &&
        routeCase.secretsProfileId
          ? {
              secretsProfileId: routeCase.secretsProfileId,
              credentialId: routeCase.credentialId,
            }
          : undefined
      );

      const persistAiSelection = vi.fn(async () => undefined);
      const setProviderRuntimeConfigField = vi.fn();
      let selection: ReturnType<typeof useSettingsCoreAiSelection> | undefined;
      const Host = () => {
        selection = useSettingsCoreAiSelection({
          /** 中文：每个用例从无活动 Provider 开始，确保路由来自本次明确选择。 */
          activeAiProvider: null,
          /** 中文：没有旧来源可被误当成新卡片的用户选择。 */
          activeAiSource: null,
          /** 中文：设置动作必须将完整路由写入唯一全局 Store。 */
          setCapabilityRoute: useSettingsStore.getState().setCapabilityRoute,
          /** 中文：记录兼容配置镜像同步，不作为请求路由真相源。 */
          setProviderRuntimeConfigField,
          /** 中文：选择后清理当前 Provider 的旧健康提示。 */
          setDomainProviderHealth: vi.fn(),
          /** 中文：记录用户选中 Provider 的账户记忆更新。 */
          persistAiSelection,
          /** 中文：路由矩阵选择不触发额外单模型探测。 */
          modelValidationByProvider: {
            ollama: {
              validate: vi.fn(async () => ({ ok: true })),
              setErrorCode: vi.fn(),
            },
          },
        });
        return null;
      };
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      roots.push(root);

      await act(async () => {
        root.render(<Host />);
        await Promise.resolve();
      });
      await act(async () => {
        await selection?.handleAiProviderChange(routeCase.providerId, {
          /** 中文：BYOK 选择传入设置页当前选中的精确凭据。 */
          ...(routeCase.credentialId && routeCase.secretsProfileId
            ? {
                credentialId: routeCase.credentialId,
                secretsProfileId: routeCase.secretsProfileId,
              }
            : {}),
        });
      });

      const settings = useSettingsStore.getState();
      const chosen = settings.capabilitySelectionByDomain.ai;
      const binding = chosen
        ? settings.capabilityBindingsById[chosen.bindingId]
        : undefined;
      expect(binding).toMatchObject({
        domain: 'ai',
        providerId: routeCase.providerId,
        serviceId: 'llm',
        source: routeCase.source,
        modelId: routeCase.modelId,
        ...('credentialId' in routeCase
          ? {
              secretsProfileId: routeCase.secretsProfileId,
              credentialId: routeCase.credentialId,
            }
          : {}),
      });
      expect(persistAiSelection).toHaveBeenCalledWith(routeCase.providerId);
    }
  );
});
