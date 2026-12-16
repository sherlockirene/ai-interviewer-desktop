// SettingsPage behavior stories.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router-dom';

import { SettingsPage } from '..';
import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';

const meta = {
  title: 'Components/SettingsPage/BehaviorSettings',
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
    onAiModelSelect: () => undefined,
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

export const PreparedState: Story = {
  args: {
    longTermMemoryEnabled: true,
    autoSendEnabled: true,
    activeAiProvider: 'ollama',
    availableAiProviders: ['openai', 'ollama'],
    providerLastValidatedAt: {
      openai: Date.now() - 60_000,
      claude: null,
      aliyun: null,
      ollama: Date.now() - 5 * 60_000,
    },
    sttAvailableProviders: ['macos', 'openai'],
    sttLastValidatedAt: {
      macos: Date.now() - 12 * 60_000,
      openai: Date.now() - 2 * 60_000,
      'tencent-asr': null,
    },
    sttAutoCommitSilenceMs: 650,
    sttAutoCommitMinChars: 10,
    questionFormatStrategy: 'basic',
    overlayOpacity: 95,
    alwaysOnTop: true,
  },
};

export const LongTermMemoryRequiresEmbedding: Story = {
  args: {
    ...meta.args,
    onToggleLongTermMemory: () => {
      window.alert?.(SETTINGS_PAGE_TEXT.advanced.memory.missingEmbeddingAlert);
    },
  },
};
