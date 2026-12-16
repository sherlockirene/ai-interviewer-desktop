import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';
// 中文：完整应用验收 Story 的 AI 设置快照；只含虚构 ID、脱敏摘要和模型目录。
import type { SettingsSnapshot } from 'renderer/store/settings/settingsStoreDefaults';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import type { FullApplicationAcceptanceScenario } from './fullApplicationAcceptanceScenarios';

const PROFILE_ID = 'default';
const CREDENTIAL_ID = 'storybook-dashscope';
const TEXT_MODEL_ID = 'qwen-plus';
const EMBEDDING_MODEL_ID = 'text-embedding-v3';
const LAST_VALIDATED_AT = Date.UTC(2026, 9, 10, 11, 55, 0);
const STORYBOOK_KNOWLEDGE_BASES: KnowledgeBaseConfig[] = [
  {
    id: 'storybook-kb-system-design',
    name: '系统设计复习笔记',
    description: '缓存、消息队列、容灾与容量治理的面试笔记。',
    source: 'file',
    searchEnabled: true,
    embeddingProviderId: 'aliyun',
    embeddingModel: EMBEDDING_MODEL_ID,
    createdAt: LAST_VALIDATED_AT,
    updatedAt: LAST_VALIDATED_AT,
  },
  {
    id: 'storybook-kb-backend-cases',
    name: '后端项目案例库',
    description: '高并发、稳定性治理与故障复盘项目案例。',
    source: 'file',
    searchEnabled: true,
    embeddingProviderId: 'aliyun',
    embeddingModel: EMBEDDING_MODEL_ID,
    createdAt: LAST_VALIDATED_AT,
    updatedAt: LAST_VALIDATED_AT,
  },
];

/** 中文：从既有快照构造正式设置页可消费的示例状态，不覆盖无关偏好。 */
export const createFullApplicationAcceptanceSettingsPatch = (
  /** 中文：Story 当前设置快照；函数只读取并返回局部状态补丁。 */
  settings: SettingsSnapshot
): Partial<SettingsSnapshot> => {
  const credential = {
    secretsProfileId: PROFILE_ID,
    credentialId: CREDENTIAL_ID,
  };
  const credentialKey = createCapabilityCredentialKey(credential);
  const aiBinding = createCapabilityBinding({
    domain: 'ai',
    providerId: 'aliyun',
    serviceId: 'llm',
    source: 'byok',
    ...credential,
    modelId: TEXT_MODEL_ID,
    validation: 'valid',
  });
  const embeddingBinding = createCapabilityBinding({
    domain: 'embedding',
    providerId: 'aliyun',
    serviceId: 'embedding',
    source: 'byok',
    ...credential,
    modelId: EMBEDDING_MODEL_ID,
    validation: 'valid',
  });
  const ocrBinding = createCapabilityBinding({
    domain: 'ocr',
    providerId: 'local-tesseract',
    serviceId: 'ocr',
    source: 'local',
    validation: 'valid',
  });

  return {
    knowledgeBases: [
      ...settings.knowledgeBases.filter(base => base.source === 'interview'),
      ...STORYBOOK_KNOWLEDGE_BASES.map(base => ({ ...base })),
    ],
    byokActiveProfileId: PROFILE_ID,
    aiAvailableProviders: ['aliyun'],
    availableProvidersByDomain: {
      ...settings.availableProvidersByDomain,
      ai: ['aliyun'],
      embedding: ['aliyun'],
      ocr: ['local-tesseract', 'local-ppocr'],
    },
    providerSourceByDomain: {
      ...settings.providerSourceByDomain,
      ai: { ...settings.providerSourceByDomain.ai, aliyun: 'byok' },
      embedding: {
        ...settings.providerSourceByDomain.embedding,
        aliyun: 'byok',
      },
      ocr: {
        ...settings.providerSourceByDomain.ocr,
        'local-tesseract': 'local',
      },
    },
    capabilityBindingsById: {
      ...settings.capabilityBindingsById,
      [aiBinding.bindingId]: aiBinding,
      [embeddingBinding.bindingId]: embeddingBinding,
      [ocrBinding.bindingId]: ocrBinding,
    },
    capabilitySelectionByDomain: {
      ...settings.capabilitySelectionByDomain,
      ai: {
        domain: 'ai',
        bindingId: aiBinding.bindingId,
        modelId: TEXT_MODEL_ID,
      },
      embedding: {
        domain: 'embedding',
        bindingId: embeddingBinding.bindingId,
        modelId: EMBEDDING_MODEL_ID,
      },
      ocr: { domain: 'ocr', bindingId: ocrBinding.bindingId },
    },
    selectedModelByDomain: {
      ...settings.selectedModelByDomain,
      ai: { ...settings.selectedModelByDomain.ai, aliyun: TEXT_MODEL_ID },
      embedding: {
        ...settings.selectedModelByDomain.embedding,
        aliyun: EMBEDDING_MODEL_ID,
      },
    },
    selectedServiceByDomain: {
      ...settings.selectedServiceByDomain,
      ai: { ...settings.selectedServiceByDomain.ai, aliyun: 'llm' },
      embedding: {
        ...settings.selectedServiceByDomain.embedding,
        aliyun: 'embedding',
      },
      ocr: {
        ...settings.selectedServiceByDomain.ocr,
        'local-tesseract': 'ocr',
      },
    },
    capabilityModelCatalogs: {
      ...settings.capabilityModelCatalogs,
      tts: { aliyun: { byok: { [credentialKey]: ['qwen3-tts-flash'] } } },
      ai: {
        ...settings.capabilityModelCatalogs.ai,
        aliyun: {
          ...settings.capabilityModelCatalogs.ai?.aliyun,
          byok: {
            ...settings.capabilityModelCatalogs.ai?.aliyun?.byok,
            [credentialKey]: [TEXT_MODEL_ID, 'qwen-turbo'],
          },
        },
      },
      embedding: {
        ...settings.capabilityModelCatalogs.embedding,
        aliyun: {
          ...settings.capabilityModelCatalogs.embedding?.aliyun,
          byok: {
            ...settings.capabilityModelCatalogs.embedding?.aliyun?.byok,
            [credentialKey]: [EMBEDDING_MODEL_ID],
          },
        },
      },
    },
    aiModelCapabilitiesBySource: {
      ...settings.aiModelCapabilitiesBySource,
      aliyun: {
        ...settings.aiModelCapabilitiesBySource.aliyun,
        byok: {
          ...settings.aiModelCapabilitiesBySource.aliyun?.byok,
          [credentialKey]: {
            ...settings.aiModelCapabilitiesBySource.aliyun?.byok?.[
              credentialKey
            ],
            [TEXT_MODEL_ID]: {},
            'qwen-turbo': {},
          },
        },
      },
    },
    providerConfigs: {
      ...settings.providerConfigs,
      aliyun: {
        ...settings.providerConfigs.aliyun,
        baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
        model: TEXT_MODEL_ID,
      },
    },
    aiLastValidatedAt: {
      ...settings.aiLastValidatedAt,
      aliyun: LAST_VALIDATED_AT,
    },
    lastValidatedAtByDomain: {
      ...settings.lastValidatedAtByDomain,
      ai: {
        ...settings.lastValidatedAtByDomain.ai,
        aliyun: LAST_VALIDATED_AT,
      },
      embedding: {
        ...settings.lastValidatedAtByDomain.embedding,
        aliyun: LAST_VALIDATED_AT,
      },
    },
  };
};

/** 中文：句窗场景使用正式 STT Service 选择快照，不伪造组件内部状态。 */
export const createFullApplicationAcceptanceScenarioSettingsPatch = (
  settings: SettingsSnapshot,
  scenario: FullApplicationAcceptanceScenario
): Partial<SettingsSnapshot> => {
  if (scenario === 'memory-search-degraded') {
    return { longTermMemoryEnabled: true };
  }
  if (scenario === 'knowledge-source-ready') {
    return {
      knowledgeBases: [
        ...settings.knowledgeBases.filter(base => base.source === 'interview'),
        {
          id: 'story-ready',
          name: 'C++ 设计模式',
          source: 'file',
          fileSource: true,
          searchEnabled: true,
          indexingStatus: 'ready',
          embeddingProviderId: 'aliyun',
          embeddingModel: EMBEDDING_MODEL_ID,
          createdAt: LAST_VALIDATED_AT,
          updatedAt: LAST_VALIDATED_AT,
        },
        {
          id: 'story-mismatch',
          name: 'React 基础知识',
          source: 'file',
          fileSource: true,
          searchEnabled: false,
          indexingStatus: 'ready',
          embeddingProviderId: 'ollama',
          embeddingModel: 'embeddinggemma:latest',
          createdAt: LAST_VALIDATED_AT,
          updatedAt: LAST_VALIDATED_AT,
        },
      ],
    };
  }
  if (scenario === 'knowledge-import-awaiting-confirmation') {
    return {
      knowledgeBases: [
        ...settings.knowledgeBases.filter(base => base.source === 'interview'),
        ...STORYBOOK_KNOWLEDGE_BASES.map(base => ({ ...base })),
        {
          id: 'f8cae670-e460-4b47-9de7-ef796bc692af',
          name: 'Storybook 待确认导入',
          description: '仅用于正式验收的合成文本存档。',
          source: 'file',
          searchEnabled: false,
          indexingStatus: 'awaiting_confirmation',
          embeddingProviderId: 'aliyun',
          embeddingModel: EMBEDDING_MODEL_ID,
          createdAt: LAST_VALIDATED_AT,
          updatedAt: LAST_VALIDATED_AT,
        },
      ],
    };
  }
  if (scenario === 'knowledge-import-failed-partial') {
    return {
      knowledgeBases: [
        ...settings.knowledgeBases.filter(base => base.source === 'interview'),
        ...STORYBOOK_KNOWLEDGE_BASES.map(base => ({ ...base })),
        {
          id: 'a14847ad-6b0a-4dc4-b953-86efea32cf98',
          name: 'Storybook 部分确认失败导入',
          description: '仅用于正式验收的合成文本存档。',
          source: 'file',
          searchEnabled: false,
          indexingStatus: 'failed',
          embeddingProviderId: 'aliyun',
          embeddingModel: EMBEDDING_MODEL_ID,
          createdAt: LAST_VALIDATED_AT,
          updatedAt: LAST_VALIDATED_AT,
        },
      ],
    };
  }
  if (scenario === 'knowledge-import-paused') {
    return {
      knowledgeBases: [
        ...settings.knowledgeBases.filter(base => base.source === 'interview'),
        ...STORYBOOK_KNOWLEDGE_BASES.map(base => ({ ...base })),
        {
          id: '49fa7b22-e80b-43e2-ae36-541aac0d8681',
          name: 'Storybook 已暂停索引',
          description: '仅用于正式验收的合成文本存档。',
          source: 'file',
          searchEnabled: false,
          indexingStatus: 'paused',
          embeddingProviderId: 'aliyun',
          embeddingModel: EMBEDDING_MODEL_ID,
          createdAt: LAST_VALIDATED_AT,
          updatedAt: LAST_VALIDATED_AT,
        },
      ],
    };
  }
  if (scenario !== 'stt-sentence-capture') return {};
  const sentenceBinding = createCapabilityBinding({
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId: 'tencent-sentence',
    source: 'byok',
    secretsProfileId: 'default',
    credentialId: 'storybook-tencent-asr',
    validation: 'valid',
  });

  return {
    availableProvidersByDomain: {
      ...settings.availableProvidersByDomain,
      stt: ['tencent-asr'],
    },
    serverManagedProvidersByDomain: {
      ...settings.serverManagedProvidersByDomain,
      stt: [],
    },
    providerSourceByDomain: {
      ...settings.providerSourceByDomain,
      stt: {
        ...settings.providerSourceByDomain.stt,
        'tencent-asr': 'byok',
      },
    },
    capabilityBindingsById: {
      ...settings.capabilityBindingsById,
      [sentenceBinding.bindingId]: sentenceBinding,
    },
    capabilitySelectionByDomain: {
      ...settings.capabilitySelectionByDomain,
      stt: {
        domain: 'stt',
        bindingId: sentenceBinding.bindingId,
      },
    },
  };
};
