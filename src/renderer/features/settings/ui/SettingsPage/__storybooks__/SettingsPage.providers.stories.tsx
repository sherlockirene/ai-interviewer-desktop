// SettingsPage provider-focused stories.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router-dom';

import { SettingsPage } from '..';

const meta = {
  title: 'Components/SettingsPage/ProviderSettings',
  component: SettingsPage,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  args: {
    longTermMemoryEnabled: false,
    autoSendEnabled: false,
    activeAiProvider: null,
    availableAiProviders: [],
    providerLastValidatedAt: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: null,
    },
    sttAvailableProviders: ['macos'],
    sttLastValidatedAt: {
      macos: Date.now() - 3 * 60_000,
      openai: null,
      'tencent-asr': null,
    },
    sttAutoCommitSilenceMs: 900,
    sttAutoCommitMinChars: 6,
    questionFormatStrategy: 'basic',
    overlayOpacity: 85,
    alwaysOnTop: false,
    hotkeyHint: 'Shift + Cmd + O',
    aiRequestTimeoutMs: 2000,
    shortTermMemoryEnabled: false,
    shortTermMemoryCount: 3,
    longTermMemoryTopK: 3,
    knowledgeBases: [],
    systemPrompt: 'Default system prompt',
    onToggleLongTermMemory: () => undefined,
    onToggleAutoSend: () => undefined,
    onAiProviderChange: () => undefined,
    onSttProviderRemove: () => undefined,
    onSttAutoCommitSilenceMsChange: () => undefined,
    onSttAutoCommitMinCharsChange: () => undefined,
    onQuestionFormatStrategyChange: () => undefined,
    aiModelOptions: {
      openai: ['gpt-4o-mini', 'gpt-4o'],
      claude: ['claude-3-5-sonnet-20240620'],
      aliyun: ['claude-3-5-sonnet-20240620'],
      ollama: ['llama3'],
    },
    aiSelectedModels: {
      openai: 'gpt-4o-mini',
      claude: 'claude-3-5-sonnet-20240620',
      aliyun: 'claude-3-5-sonnet-20240620',
      ollama: 'llama3',
    },
    aiProviderErrors: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: null,
    },
    byokCredentialSummariesByProvider: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: [],
    },
    aiByokSelectedKeyIds: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: '',
    },
    byokProfiles: ['default', 'work'],
    byokActiveProfileId: 'default',
    onAiModelSelect: () => undefined,
    onByokActiveProfileChange: () => undefined,
    onAiByokKeySelect: () => undefined,
    onAiByokKeyCopy: () => undefined,
    onAiByokKeyDelete: () => undefined,
    byokAddProvider: 'openai',
    byokAddLabel: '',
    byokAddStatus: 'idle',
    byokAddErrorMessage: null,
    onByokAddProviderChange: () => undefined,
    onByokAddLabelChange: () => undefined,
    onByokAddSubmit: () => undefined,
    embeddingAvailableProviders: [],
    activeEmbeddingProvider: null,
    embeddingProviderLastValidatedAt: { ollama: null },
    embeddingModelOptions: { ollama: [] },
    embeddingSelectedModels: { ollama: '' },
    embeddingProviderErrors: { ollama: null },
    onEmbeddingModelSelect: () => undefined,
    onEmbeddingProviderChange: () => undefined,
    onAvailableProviderRemove: () => undefined,
    onOverlayOpacityChange: () => undefined,
    onToggleAlwaysOnTop: () => undefined,
    onAiRequestTimeoutMsChange: () => undefined,
    onToggleShortTermMemory: () => undefined,
    onShortTermMemoryCountChange: () => undefined,
    onLongTermMemoryTopKChange: () => undefined,
    onToggleKnowledgeBaseSearch: () => undefined,
    onRemoveKnowledgeBase: () => undefined,
    onUpdateKnowledgeBaseName: () => undefined,
    onImportKnowledgeBaseFiles: () => undefined,
    onSystemPromptChange: () => undefined,
    isEmbedded: true,
  },
} satisfies Meta<typeof SettingsPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const UnverifiedProviders: Story = {
  args: {
    ...meta.args,
  },
};

export const TextSelected: Story = {
  args: {
    ...meta.args,
    activeAiProvider: 'openai',
    availableAiProviders: ['openai'],
    providerLastValidatedAt: {
      openai: Date.now() - 2 * 60_000,
      claude: null,
      aliyun: null,
      ollama: null,
    },
    sttAvailableProviders: ['macos'],
    sttLastValidatedAt: {
      macos: Date.now() - 10 * 60_000,
      openai: null,
      'tencent-asr': null,
    },
  },
};

export const ProviderAvailabilityGrid: Story = {
  args: {
    ...meta.args,
    activeAiProvider: 'ollama',
    availableAiProviders: ['openai', 'ollama'],
    providerLastValidatedAt: {
      openai: Date.now() - 3 * 60_000,
      claude: null,
      aliyun: null,
      ollama: Date.now() - 20 * 60_000,
    },
    aiModelOptions: {
      openai: ['gpt-4o-mini', 'gpt-4o'],
      claude: [],
      aliyun: [],
      ollama: ['llama3', 'mistral'],
    },
    aiSelectedModels: {
      openai: 'gpt-4o-mini',
      claude: '',
      aliyun: '',
      ollama: 'llama3',
    },
    aiProviderErrors: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: null,
    },
    sttAvailableProviders: ['macos', 'openai'],
    sttLastValidatedAt: {
      macos: Date.now() - 9 * 60_000,
      openai: Date.now() - 4 * 60_000,
      'tencent-asr': null,
    },
  },
};

export const MultiProviderMix: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['openai', 'ollama', 'claude'],
    activeAiProvider: 'ollama',
    providerLastValidatedAt: {
      openai: Date.now() - 80_000,
      claude: Date.now() - 15_000,
      aliyun: Date.now() - 15_000,
      ollama: Date.now() - 45_000,
    },
    aiModelOptions: {
      openai: ['gpt-4o-mini', 'gpt-4o'],
      claude: ['claude-3-5-sonnet-20240620'],
      aliyun: ['claude-3-5-sonnet-20240620'],
      ollama: ['llama3', 'llama3.1'],
    },
    aiSelectedModels: {
      openai: 'gpt-4o-mini',
      claude: 'claude-3-5-sonnet-20240620',
      aliyun: 'claude-3-5-sonnet-20240620',
      ollama: 'llama3.1',
    },
    aiProviderErrors: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: null,
    },
    sttAvailableProviders: ['macos', 'openai'],
    sttLastValidatedAt: {
      macos: Date.now() - 10 * 60_000,
      openai: Date.now() - 3 * 60_000,
      'tencent-asr': null,
    },
  },
};

export const ProviderSourceMix: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['ollama'],
    activeAiProvider: 'ollama',
    aiProviderOrigins: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: 'server',
    },
    aiProviderSourceCapabilities: {
      openai: { byok: false, server: false },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: true, server: true },
    },
    sttAvailableProviders: ['macos', 'tencent-asr'],
  },
};

export const ByokKeyRowVisible: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['ollama'],
    activeAiProvider: 'ollama',
    aiProviderOrigins: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: 'byok',
    },
    aiProviderSourceCapabilities: {
      openai: { byok: false, server: false },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: true, server: true },
    },
    providerLastValidatedAt: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: Date.now() - 30_000,
    },
    aiModelOptions: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: ['llama3.1', 'qwen2.5'],
    },
    aiSelectedModels: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: 'llama3.1',
    },
    byokCredentialSummariesByProvider: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: [
        {
          credentialId: 'work-key',
          label: 'Work',
          displayMask: '****1234',
          createdAt: Date.now() - 3600_000,
          updatedAt: Date.now() - 120_000,
          lastVerifiedAt: Date.now() - 120_000,
        },
        {
          credentialId: 'home-key',
          label: 'Home',
          displayMask: '****5678',
          createdAt: Date.now() - 7200_000,
          updatedAt: Date.now() - 240_000,
          lastVerifiedAt: Date.now() - 240_000,
        },
      ],
    },
    aiByokSelectedKeyIds: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: 'work-key',
    },
  },
};

export const ServerSourceHidesByokKeyRow: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['ollama'],
    activeAiProvider: 'ollama',
    aiProviderOrigins: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: 'server',
    },
    aiProviderSourceCapabilities: {
      openai: { byok: false, server: false },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: true, server: true },
    },
    aiModelOptions: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: ['llama3.1'],
    },
    aiSelectedModels: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: 'llama3.1',
    },
    byokCredentialSummariesByProvider: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: [
        {
          credentialId: 'server-ignored-key',
          label: 'Should stay hidden',
          displayMask: '****hide',
          createdAt: Date.now() - 3600_000,
          updatedAt: Date.now() - 120_000,
        },
      ],
    },
    aiByokSelectedKeyIds: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: 'server-ignored-key',
    },
  },
};

export const ByokKeyRowEmpty: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['ollama'],
    activeAiProvider: 'ollama',
    aiProviderOrigins: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: 'byok',
    },
    aiProviderSourceCapabilities: {
      openai: { byok: false, server: false },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: true, server: true },
    },
    providerLastValidatedAt: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: Date.now() - 30_000,
    },
    aiModelOptions: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: ['llama3.1'],
    },
    aiSelectedModels: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: 'llama3.1',
    },
    byokCredentialSummariesByProvider: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: [],
    },
    aiByokSelectedKeyIds: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: '',
    },
  },
};

export const ByokModelRequiredHint: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['ollama'],
    activeAiProvider: 'ollama',
    aiProviderOrigins: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: 'byok',
    },
    aiProviderSourceCapabilities: {
      openai: { byok: false, server: false },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: true, server: true },
    },
    providerLastValidatedAt: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: Date.now() - 30_000,
    },
    aiModelOptions: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: ['llama3.1', 'qwen2.5'],
    },
    aiSelectedModels: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: '',
    },
    byokCredentialSummariesByProvider: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: [
        {
          credentialId: 'default',
          displayMask: '****ault',
          createdAt: Date.now() - 3600_000,
          updatedAt: Date.now() - 120_000,
          lastVerifiedAt: Date.now() - 120_000,
        },
      ],
    },
    aiByokSelectedKeyIds: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: 'default',
    },
  },
};

export const OpenAiByokKeyRow: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['openai'],
    activeAiProvider: 'openai',
    aiProviderOrigins: {
      openai: 'byok',
      claude: null,
      aliyun: null,
      ollama: null,
    },
    aiProviderSourceCapabilities: {
      openai: { byok: true, server: false },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: false, server: false },
    },
    providerLastValidatedAt: {
      openai: Date.now() - 30_000,
      claude: null,
      aliyun: null,
      ollama: null,
    },
    aiModelOptions: {
      openai: ['gpt-4o-mini', 'gpt-4o'],
      claude: [],
      aliyun: [],
      ollama: [],
    },
    aiSelectedModels: {
      openai: 'gpt-4o-mini',
      claude: '',
      aliyun: '',
      ollama: '',
    },
    byokCredentialSummariesByProvider: {
      openai: [
        {
          credentialId: 'personal-openai-key',
          label: 'Personal',
          displayMask: '****live',
          createdAt: Date.now() - 3600_000,
          updatedAt: Date.now() - 120_000,
          lastVerifiedAt: Date.now() - 120_000,
        },
      ],
      claude: [],
      aliyun: [],
      ollama: [],
    },
    aiByokSelectedKeyIds: {
      openai: 'personal-openai-key',
      claude: '',
      aliyun: '',
      ollama: '',
    },
  },
};

export const AddByokValidating: Story = {
  args: {
    ...meta.args,
    byokAddProvider: 'openai',
    byokAddLabel: 'Personal',
    byokAddStatus: 'validating',
  },
};

export const AddByokTencentError: Story = {
  args: {
    ...meta.args,
    byokAddProvider: 'tencent-asr',
    byokAddStatus: 'error',
    byokAddErrorMessage: 'Tencent SecretId does not exist.',
  },
};

export const OllamaModelError: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['ollama'],
    activeAiProvider: 'ollama',
    providerLastValidatedAt: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: Date.now() - 60_000,
    },
    aiModelOptions: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: ['llama3'],
    },
    aiSelectedModels: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: '',
    },
    aiProviderErrors: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: 'provider_not_configured',
    },
  },
};

export const EmbeddingUnconfigured: Story = {
  args: {
    ...meta.args,
    embeddingAvailableProviders: [],
    activeEmbeddingProvider: null,
    embeddingModelOptions: { ollama: [] },
    embeddingSelectedModels: { ollama: '' },
  },
};

export const EmbeddingConfigured: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['ollama'],
    providerLastValidatedAt: {
      openai: null,
      claude: null,
      aliyun: null,
      ollama: Date.now() - 5 * 60_000,
    },
    embeddingAvailableProviders: ['ollama'],
    activeEmbeddingProvider: 'ollama',
    embeddingModelOptions: { ollama: ['embeddinggemma', 'bge-large'] },
    embeddingSelectedModels: { ollama: 'embeddinggemma' },
    embeddingProviderLastValidatedAt: {
      ollama: Date.now() - 5 * 60_000,
    },
  },
};

export const EmbeddingValidationError: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['ollama'],
    embeddingAvailableProviders: ['ollama'],
    activeEmbeddingProvider: 'ollama',
    embeddingModelOptions: { ollama: ['embeddinggemma'] },
    embeddingSelectedModels: { ollama: '' },
    embeddingProviderErrors: { ollama: 'provider_not_configured' },
  },
};

export const AiByokOnlyCard: Story = {
  args: {
    ...meta.args,
    availableAiProviders: ['openai'],
    activeAiProvider: 'openai',
    aiProviderOrigins: {
      openai: 'byok',
      claude: null,
      aliyun: null,
      ollama: null,
    },
    aiProviderSourceCapabilities: {
      openai: { byok: true, server: false },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: false, server: false },
    },
    byokCredentialSummariesByProvider: {
      openai: [
        {
          credentialId: 'default1',
          displayMask: '****abcd',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
      claude: [],
      aliyun: [],
      ollama: [],
    },
    aiByokSelectedKeyIds: {
      openai: 'default1',
      claude: '',
      aliyun: '',
      ollama: '',
    },
  },
};

export const SttServerOnlyCard: Story = {
  args: {
    ...meta.args,
    sttAvailableProviders: ['macos', 'tencent-asr'],
  },
};

export const EmbeddingDualSourceCard: Story = {
  args: {
    ...meta.args,
    embeddingAvailableProviders: ['ollama'],
    activeEmbeddingProvider: 'ollama',
    embeddingProviderOrigins: {
      openai: null,
      ollama: 'server',
    },
    embeddingProviderSourceCapabilities: {
      openai: { byok: false, server: false },
      ollama: { byok: true, server: true },
    },
    embeddingModelOptions: { ollama: ['embeddinggemma', 'bge-large'] },
    embeddingSelectedModels: { ollama: 'embeddinggemma' },
    byokCredentialSummariesByProvider: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: [
        {
          credentialId: 'default2',
          displayMask: '****ef12',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
    },
    aiByokSelectedKeyIds: {
      openai: '',
      claude: '',
      aliyun: '',
      ollama: 'default2',
    },
  },
};

export const OcrEmptyFallback: Story = {
  args: {
    ...meta.args,
    embeddingAvailableProviders: [],
    sttAvailableProviders: ['macos'],
    availableAiProviders: [],
  },
};
