// Stories for Embedding provider selection readiness and route rejection.
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';

import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { EmbeddingProviderCard } from '../EmbeddingProviderCard';

/** 中文：构造 DashScope Embedding 卡片的基础状态，所有故事复用同一组 UI 文案。 */
const baseArgs: ComponentProps<typeof EmbeddingProviderCard> = {
  providerId: 'aliyun',
  text: SETTINGS_PAGE_TEXT.providerSettings.available,
  availableCardBase: 'rounded-2xl border border-white/10 bg-zinc-950/35 p-3',
  availableCardSelected: 'bg-emerald-400/8 ring-emerald-400/45',
  isSelected: false,
  source: 'server',
  sourceCapabilities: { byok: true, server: true },
  byokKeySummaries: [],
  selectedByokKeyId: '',
  selectedByokSecretsProfileId: 'default',
  modelOptions: ['text-embedding-v4'],
  selectedModel: 'text-embedding-v4',
  lastValidatedAt: 1_790_000_000_000,
  errorCode: null,
  onSourceChange: () => undefined,
  onByokKeySelect: () => undefined,
  onByokKeyCopy: () => undefined,
  onByokKeyDelete: () => undefined,
  onModelChange: () => undefined,
  onSelect: () => undefined,
  onRemove: () => undefined,
};

const meta = {
  title: 'Components/SettingsPage/EmbeddingSelection',
  component: EmbeddingProviderCard,
  args: baseArgs,
  decorators: [
    Story => (
      <div className="max-w-3xl p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EmbeddingProviderCard>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 中文：模型未选定时，选择按钮禁用并明确提示先选模型。 */
export const ModelRequired: Story = {
  args: {
    ...baseArgs,
    selectedModel: '',
  },
};

/** 中文：完整路由被设置 Store 拒绝时，卡片显示可操作的配置提示。 */
export const RouteRejected: Story = {
  args: {
    ...baseArgs,
    errorCode: 'provider_source_not_selected',
  },
};

/** 中文：模型和路由完整时，卡片显示已选择状态。 */
export const Selected: Story = {
  args: {
    ...baseArgs,
    isSelected: true,
  },
};

/** 中文：尚无活动能力时，首次添加 Ollama 从凭据目录选模型并提交正式选择。 */
export const FirstOllamaByokReady: Story = {
  args: {
    providerId: 'ollama',
    isSelected: true,
    source: 'byok',
    sourceCapabilities: { byok: true, server: false },
    byokKeySummaries: [
      {
        credentialId: 'story-credential',
        displayMask: '本地地址',
        createdAt: 1,
        updatedAt: 1,
        lastVerifiedAt: 1,
      },
    ],
    selectedByokKeyId: 'story-credential',
    modelOptions: ['embeddinggemma:latest'],
    selectedModel: 'embeddinggemma:latest',
  },
};

/** 中文：凭据有效但未发现 Embedding 模型，不能伪造目录或提交空模型。 */
export const FirstOllamaByokEmptyCatalog: Story = {
  args: {
    ...FirstOllamaByokReady.args,
    isSelected: false,
    modelOptions: [],
    selectedModel: '',
  },
};
