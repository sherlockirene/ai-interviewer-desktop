import { vi } from 'vitest';
import type {
  CapabilityBinding,
  CapabilityDomain,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import type { CapabilityModelCatalogs } from
  'shared/capabilities/modelCatalog';
import type { CapabilityModelCatalogSource } from
  'shared/capabilities/modelCatalog';

/** 中文：在测试开始前直接种入正式路由状态，不调用生产 Store 动作或旧镜像字段。 */
export const seedCapabilityRoute = (
  /** 中文：承载测试路由状态的设置桩。 */
  settings: any,
  /** 中文：测试要预置的完整能力绑定。 */
  binding: CapabilityBinding
): void => {
  settings.capabilityBindingsById[binding.bindingId] = binding;
  settings.capabilitySelectionByDomain[binding.domain] = {
    domain: binding.domain,
    bindingId: binding.bindingId,
    ...(binding.modelId ? { modelId: binding.modelId } : {}),
  };
};

export const createSettingsMock = (): any => {
  const settings: any = {
    domainLastAuthenticatedSelectionByUser: {},
    aiAvailableProviders: [],
    aiServerManagedProviders: [],
    aiModelCapabilitiesBySource: {},
    availableProvidersByDomain: {
      ai: [],
      stt: [],
      embedding: [],
      tts: [],
      ocr: [],
    },
    serverManagedProvidersByDomain: {
      ai: [],
      stt: [],
      embedding: [],
      tts: [],
      ocr: [],
    },
    aiLastValidatedAt: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: null,
    },
    lastValidatedAtByDomain: {
      ai: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: null,
      },
      embedding: {
        openai: null,
        ollama: null,
        aliyun: null,
      },
      stt: {
        macos: null,
        openai: null,
        'tencent-asr': null,
      },
      tts: {},
      ocr: {},
    },
    sttLastValidatedAt: {
      macos: null,
      openai: null,
      'tencent-asr': null,
    },
    selectedModelByDomain: {
      ai: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: '',
      },
      embedding: {
        openai: '',
        ollama: '',
        aliyun: '',
      },
      stt: {},
      tts: {},
      ocr: {},
    },
    providerSourceByDomain: {
      ai: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'byok',
        ollama: 'byok',
      },
      stt: {
        macos: 'local',
        openai: 'byok',
        'tencent-asr': 'byok',
      },
      embedding: {
        openai: 'byok',
        ollama: 'byok',
        aliyun: 'byok',
      },
      tts: {},
      ocr: {},
    },
    /** 中文：测试设置单例中的完整能力绑定索引。 */
    capabilityBindingsById: {} as Record<string, CapabilityBinding>,
    /** 中文：测试设置单例中的能力域冻结选择。 */
    capabilitySelectionByDomain: {} as Partial<
      Record<CapabilityDomain, CapabilitySelection>
    >,
    /** 中文：设置页当前选择的 BYOK 凭据档案；空值表示默认档案。 */
    byokActiveProfileId: '',
    selectedServiceByDomain: {
      ai: {},
      embedding: {},
      stt: {},
      tts: {},
      ocr: {},
    },
    providerConfigs: {
      aliyun: { model: 'qwen-plus' },
      openai: { model: '' },
      ollama: { model: '' },
      claude: { model: '' },
    },
    capabilityModelCatalogs: {} as CapabilityModelCatalogs,
    tencentAsrSecretId: '',
    tencentAsrSecretKey: '',
    setAiAvailableProviders: vi.fn(),
    setAiServerManagedProviders: vi.fn(),
    setDomainAvailableProviders: vi.fn(),
    setDomainServerManagedProviders: vi.fn(),
    setDomainProviderSource: vi.fn(),
    setAiProviderSource: vi.fn(),
    setEmbeddingProviderSource: vi.fn(),
    setAiProvider: vi.fn(),
    setEmbeddingProvider: vi.fn(),
    setDomainLastAuthenticatedSelectionForUser: vi.fn(),
    setOllamaServerBaseUrl: vi.fn(),
    setAiServerDualChannelPricingProviders: vi.fn(),
    setAiServerReserveEstimates: vi.fn(),
    setAiServerReservePolicies: vi.fn(),
    setAiModelCapabilitiesBySource: vi.fn(),
    /** 中文：模拟真实 Store 按域、Provider、来源替换模型目录。 */
    setCapabilityModelCatalog: vi.fn(
      (
        domain: CapabilityDomain,
        providerId: string,
        source: CapabilityModelCatalogSource,
        models: string[]
      ) => {
        settings.capabilityModelCatalogs = {
          ...settings.capabilityModelCatalogs,
          [domain]: {
            ...settings.capabilityModelCatalogs[domain],
            [providerId]: {
              ...settings.capabilityModelCatalogs[domain]?.[providerId],
              [source]: [...models],
            },
          },
        };
      }
    ),
    setProviderRuntimeConfigField: vi.fn(),
    setDomainSelectedModel: vi.fn(),
    setEmbeddingModel: vi.fn(),
    setAiLastValidatedAt: vi.fn(),
    setDomainLastValidatedAt: vi.fn(),
    setSttLastValidatedAt: vi.fn(),
    setDomainProviderHealth: vi.fn(),
    upsertCapabilityBinding: vi.fn(),
    removeCapabilityBindingsById: vi.fn((bindingIds: readonly string[]) => {
      for (const bindingId of bindingIds) {
        delete settings.capabilityBindingsById[bindingId];
      }
      const activeSelection = settings.capabilitySelectionByDomain.stt;
      if (activeSelection && bindingIds.includes(activeSelection.bindingId)) {
        delete settings.capabilitySelectionByDomain.stt;
        settings.providerSourceByDomain.stt = {};
        settings.selectedServiceByDomain.stt = {};
      }
    }),
    setCapabilitySelection: vi.fn(),
    /** 中文：模拟正式路由动作一次性写入 Binding 与 Selection。 */
    setCapabilityRoute: vi.fn(
      (
        /** 中文：设置页或账户恢复刚刚确认的完整能力路由。 */
        binding: CapabilityBinding
      ) => {
        settings.capabilityBindingsById[binding.bindingId] = binding;
        settings.capabilitySelectionByDomain[binding.domain] = {
          domain: binding.domain,
          bindingId: binding.bindingId,
          ...(binding.modelId ? { modelId: binding.modelId } : {}),
        };
        settings.providerSourceByDomain[binding.domain][binding.providerId] =
          binding.source;
        settings.selectedServiceByDomain[binding.domain][binding.providerId] =
          binding.serviceId;
        if (binding.modelId) {
          settings.selectedModelByDomain[binding.domain][binding.providerId] =
            binding.modelId;
        }
        const available = settings.availableProvidersByDomain[binding.domain];
        if (!available.includes(binding.providerId)) {
          settings.availableProvidersByDomain[binding.domain] = [
            ...available,
            binding.providerId,
          ];
        }
      }
    ),
    clearCapabilitySelection: vi.fn(),
  };
  // 中文：测试桩模拟真实 Settings Store 的同步写入，确保目录同步测试验证正式选择状态。
  settings.upsertCapabilityBinding = vi.fn((binding: CapabilityBinding) => {
    settings.capabilityBindingsById[binding.bindingId] = binding;
  });
  settings.setCapabilitySelection = vi.fn((selection: CapabilitySelection) => {
    settings.capabilitySelectionByDomain[selection.domain] = selection;
  });
  return settings;
};
