// Stories for SettingsProviderSection capability source semantics.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useState } from 'react';

import type {
  ByokAddFieldBindingKey,
  ByokAddProviderId,
  ByokCredentialEditTarget,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import { createCapabilityBindingId } from 'shared/capabilities/capabilitySelection';
import type { MacosSttAuthorizationStatus } from 'shared/stt/types';
import { SettingsProviderSection } from '../sections/provider/ui/SettingsProviderSection';
import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';

const buildMacosAuthStatus = (
  /** 中文：故事场景中模拟的 macOS Speech 授权状态。 */
  speech: MacosSttAuthorizationStatus['speech']
): MacosSttAuthorizationStatus => ({
  microphone: 'authorized',
  speech,
  micGranted: true,
  speechGranted: speech === 'authorized',
});

/** 中文：Story 使用的已验证 STT 能力绑定，模拟设置页发布给 UI 的唯一目录。 */
const sttCapabilityBindings: CapabilityBinding[] = [
  {
    bindingId: 'stt:macos:macos-native:local::',
    domain: 'stt',
    providerId: 'macos',
    serviceId: 'macos-native',
    source: 'local',
    validation: 'valid',
  },
  {
    bindingId: 'stt:tencent-asr:tencent-sentence:byok:work:credential-work:',
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId: 'tencent-sentence',
    source: 'byok',
    secretsProfileId: 'work',
    credentialId: 'credential-work',
    validation: 'valid',
  },
  {
    bindingId: 'stt:tencent-asr:tencent-sentence:server::',
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId: 'tencent-sentence',
    source: 'server',
    validation: 'valid',
  },
  {
    bindingId: 'stt:tencent-asr:tencent-realtime:byok:work:credential-work:',
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId: 'tencent-realtime',
    source: 'byok',
    secretsProfileId: 'work',
    credentialId: 'credential-work',
    validation: 'valid',
  },
  {
    bindingId: 'stt:tencent-asr:tencent-realtime:server::',
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId: 'tencent-realtime',
    source: 'server',
    validation: 'valid',
  },
];

/** 中文：构造 Story 中模拟的 Tencent Service 与来源绑定。 */
const createTencentStoryBinding = (
  /** 中文：本例展示的一句话或持续识别 Service。 */
  serviceId: 'tencent-sentence' | 'tencent-realtime',
  /** 中文：BYOK 绑定的安全档案和凭据；Server 来源传 null。 */
  credential: { secretsProfileId: string; credentialId: string } | null
): CapabilityBinding => {
  const source = credential ? 'byok' : 'server';
  return {
    bindingId: createCapabilityBindingId({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId,
      source,
      ...(credential ?? {}),
    }),
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId,
    source,
    ...(credential ?? {}),
    validation: 'valid',
  };
};

/** 中文：Story 初始冻结的 STT 完整选择。 */
const sttCapabilitySelection: CapabilitySelection = {
  domain: 'stt',
  bindingId: 'stt:tencent-asr:tencent-sentence:server::',
};

const baseArgs: ComponentProps<typeof SettingsProviderSection> = {
  heading: SETTINGS_PAGE_TEXT.providerSettings.available.heading,
  description: SETTINGS_PAGE_TEXT.providerSettings.available.description,
  text: SETTINGS_PAGE_TEXT.providerSettings.available,
  textAvailableProviders: ['openai', 'ollama'],
  activeAiProvider: 'openai',
  aiProviderOrigins: {
    openai: 'byok',
    claude: null,
    aliyun: null,
    ollama: 'server',
  },
  aiProviderSourceCapabilities: {
    openai: { byok: true, server: true },
    claude: { byok: false, server: false },
    aliyun: { byok: false, server: false },
    ollama: { byok: true, server: true },
  },
  providerLastValidatedAt: {
    openai: Date.now() - 120_000,
    claude: null,
    aliyun: null,
    ollama: Date.now() - 60_000,
  },
  aiModelOptions: {
    openai: ['gpt-4o-mini'],
    claude: [],
    aliyun: [],
    ollama: ['llama3'],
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
  byokCredentialSummariesByProvider: {
    openai: [
      {
        credentialId: 'default',
        label: 'work',
        displayMask: '****1234',
        createdAt: Date.now() - 360_000,
        updatedAt: Date.now() - 180_000,
      },
    ],
    claude: [],
    aliyun: [],
    ollama: [
      {
        credentialId: 'default',
        label: 'local',
        displayMask: '****11434',
        createdAt: Date.now() - 360_000,
        updatedAt: Date.now() - 180_000,
      },
    ],
    'tencent-asr': [
      {
        credentialId: 'credential-work',
        label: 'Work Tencent Key',
        displayMask: '****6789',
        createdAt: Date.now() - 360_000,
        updatedAt: Date.now() - 180_000,
      },
    ],
  },
  aiByokSelectedKeyIds: {
    openai: 'default',
    claude: '',
    aliyun: '',
    ollama: 'default',
  },
  embeddingByokSelectedKeyIds: {
    openai: 'default',
    claude: '',
    aliyun: '',
    ollama: 'default',
  },
  byokProfiles: ['default', 'work'],
  byokActiveProfileId: 'default',
  onAiModelChange: () => undefined,
  onByokActiveProfileChange: () => undefined,
  onByokProfileCreate: () => undefined,
  onByokProfileRename: () => undefined,
  onByokProfileDelete: () => undefined,
  byokProfileError: null,
  onAiByokKeySelect: () => undefined,
  onAiByokKeyCopy: () => undefined,
  onAiByokKeyDelete: () => undefined,
  onEmbeddingByokKeySelect: () => undefined,
  onEmbeddingByokKeyCopy: () => undefined,
  onEmbeddingByokKeyDelete: () => undefined,
  byokAddProvider: 'openai',
  byokAddLabel: '',
  byokAddFieldValues: {
    'openai.apiKey': 'sk-xxx',
    'openai.baseUrl': 'https://api.openai.com/v1',
  },
  byokAddStatus: 'idle',
  byokAddErrorMessage: null,
  onByokAddProviderChange: () => undefined,
  onByokAddLabelChange: () => undefined,
  onByokAddFieldValueChange: () => undefined,
  onByokAddSubmit: () => undefined,
  embeddingAvailableProviders: ['openai', 'ollama'],
  activeEmbeddingProvider: 'ollama',
  embeddingProviderOrigins: {
    openai: 'server',
    ollama: 'byok',
  },
  embeddingProviderSourceCapabilities: {
    openai: { byok: true, server: true },
    ollama: { byok: true, server: true },
  },
  embeddingProviderLastValidatedAt: {
    openai: Date.now() - 120_000,
    ollama: Date.now() - 60_000,
  },
  embeddingModelOptions: {
    openai: ['text-embedding-3-small'],
    ollama: ['nomic-embed-text'],
  },
  embeddingSelectedModels: {
    openai: 'text-embedding-3-small',
    ollama: 'nomic-embed-text',
  },
  embeddingProviderErrors: {
    openai: null,
    ollama: null,
  },
  onEmbeddingModelChange: () => undefined,
  sttAvailableProviders: ['macos', 'tencent-asr'],
  sttCapabilityBindings,
  sttCapabilitySelection,
  sttMacosAuthStatus: {
    microphone: 'authorized',
    speech: 'authorized',
    micGranted: true,
    speechGranted: true,
  },
  sttMacosAuthErrorCode: null,
  sttLastValidatedAt: {
    macos: Date.now() - 60_000,
    openai: null,
    'tencent-asr': Date.now() - 90_000,
  },
  onAiProviderChange: () => undefined,
  onAiProviderSourceChange: () => undefined,
  onAvailableProviderRemove: () => undefined,
  onEmbeddingProviderChange: () => undefined,
  onEmbeddingProviderSourceChange: () => undefined,
  onSttServiceChange: () => undefined,
  onRequestSttMacosAuthStatus: () => undefined,
  onSttProviderRemove: () => undefined,
};

const TaskSpecificModelSelectionStory = (
  props: ComponentProps<typeof SettingsProviderSection>
) => {
  const [taskModels, setTaskModels] = useState(
    props.aiTaskModelOverrides ?? {}
  );
  return (
    <SettingsProviderSection
      {...props}
      aiTaskModelOverrides={taskModels}
      onAiTaskModelOverrideChange={(taskType, modelId) => {
        setTaskModels(current => ({ ...current, [taskType]: modelId }));
      }}
    />
  );
};

const TencentAsrCredentialSelectionStory = (
  props: ComponentProps<typeof SettingsProviderSection>
) => {
  const [selection, setSelection] = useState(props.sttCapabilitySelection);
  return (
    <SettingsProviderSection
      {...props}
      sttCapabilitySelection={selection}
      onSttServiceChange={(_providerId, _serviceId, _source, bindingId) => {
        if (bindingId) {
          setSelection({ domain: 'stt', bindingId });
        }
      }}
    />
  );
};

/** 中文：Story 模拟用户从 STT 卡片进入统一凭据编辑流程。 */
const TencentCredentialEditStory = (
  settingsProps: ComponentProps<typeof SettingsProviderSection>
) => {
  const [credentialId, setCredentialId] = useState<string | null>(null);
  const [provider, setProvider] = useState<ByokAddProviderId>(
    settingsProps.byokAddProvider ?? 'tencent-asr'
  );
  const [label, setLabel] = useState('');
  const [fieldValues, setFieldValues] = useState(
    settingsProps.byokAddFieldValues ?? {}
  );

  return (
    <SettingsProviderSection
      {...settingsProps}
      byokAddProvider={provider}
      byokAddLabel={label}
      byokAddFieldValues={fieldValues}
      editingCredentialId={credentialId}
      onByokCredentialEdit={(target: ByokCredentialEditTarget) => {
        if (target.domain !== 'stt') {
          return Promise.resolve(false);
        }
        setCredentialId(target.credentialId);
        setProvider('tencent-asr');
        setLabel(target.displayName ?? '');
        setFieldValues({
          'tencent.appId': '100037697051',
          'tencent.secretId': 'AKID••••••••••••',
          'tencent.secretKey': 'example-secret-key',
        });
        return Promise.resolve(true);
      }}
      onByokAddProviderChange={setProvider}
      onByokAddLabelChange={setLabel}
      onByokAddFieldValueChange={(
        /** 中文：Story 中模拟用户正在编辑的安全凭据字段。 */
        bindingKey: ByokAddFieldBindingKey,
        /** 中文：Story 中模拟用户输入的字段值。 */
        value: string
      ) => setFieldValues(current => ({ ...current, [bindingKey]: value }))}
      onByokAddCancel={() => {
        setCredentialId(null);
        setLabel('');
        setFieldValues({});
      }}
    />
  );
};

const meta = {
  title: 'Components/SettingsPage/ProviderSection',
  component: SettingsProviderSection,
  tags: ['autodocs'],
  args: baseArgs,
} satisfies Meta<typeof SettingsProviderSection>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 中文：三个凭据编辑故事共用同一条真实 STT BYOK 卡片夹具。 */
const tencentCredentialEditArgs: ComponentProps<
  typeof SettingsProviderSection
> = {
  ...baseArgs,
  sttCapabilityBindings: [
    createTencentStoryBinding('tencent-realtime', {
      secretsProfileId: 'work',
      credentialId: 'credential-work',
    }),
    createTencentStoryBinding('tencent-realtime', null),
  ],
  sttCapabilitySelection: {
    domain: 'stt',
    bindingId: createTencentStoryBinding('tencent-realtime', {
      secretsProfileId: 'work',
      credentialId: 'credential-work',
    }).bindingId,
  },
};

export const DualSource: Story = {};

export const MacosSpeechAuthorized: Story = {
  args: {
    ...baseArgs,
    sttMacosAuthStatus: buildMacosAuthStatus('authorized'),
  },
};

export const MacosSpeechNotDetermined: Story = {
  args: {
    ...baseArgs,
    sttMacosAuthStatus: buildMacosAuthStatus('not_determined'),
  },
};

export const MacosSpeechDenied: Story = {
  args: {
    ...baseArgs,
    sttMacosAuthStatus: buildMacosAuthStatus('denied'),
  },
};

export const MacosSpeechRestricted: Story = {
  args: {
    ...baseArgs,
    sttMacosAuthStatus: buildMacosAuthStatus('restricted'),
  },
};

export const MacosSpeechUnknown: Story = {
  args: {
    ...baseArgs,
    sttMacosAuthStatus: buildMacosAuthStatus('unknown'),
  },
};

export const ServerOnly: Story = {
  args: {
    ...baseArgs,
    aiProviderOrigins: {
      openai: 'server',
      claude: null,
      aliyun: null,
      ollama: 'server',
    },
    aiProviderSourceCapabilities: {
      openai: { byok: false, server: true },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: false, server: true },
    },
    byokCredentialSummariesByProvider: {
      openai: [],
      claude: [],
      aliyun: [],
      ollama: [],
    },
    embeddingProviderOrigins: {
      openai: 'server',
      ollama: 'server',
    },
    embeddingProviderSourceCapabilities: {
      openai: { byok: false, server: true },
      ollama: { byok: false, server: true },
    },
  },
};

export const ByokOnly: Story = {
  args: {
    ...baseArgs,
    aiProviderOrigins: {
      openai: 'byok',
      claude: null,
      aliyun: null,
      ollama: 'byok',
    },
    aiProviderSourceCapabilities: {
      openai: { byok: true, server: false },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: true, server: false },
    },
    embeddingProviderOrigins: {
      openai: 'byok',
      ollama: 'byok',
    },
    embeddingProviderSourceCapabilities: {
      openai: { byok: true, server: false },
      ollama: { byok: true, server: false },
    },
  },
};

export const TaskModelUnavailableAfterSourceSwitch: Story = {
  args: {
    ...baseArgs,
    activeAiProvider: 'openai',
    aiModelOptions: {
      openai: ['gpt-4o-mini'],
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
    aiTaskModelOverrides: {
      'interview-answer': null,
      'interview-context-resume': null,
      'interview-context-job': null,
      'replay-card-review': 'gpt-4o',
      'replay-session-review': null,
    },
    aiTaskModelOverrideUnavailable: { 'replay-card-review': true },
  },
};

export const TaskSpecificModelSelection: Story = {
  render: args => <TaskSpecificModelSelectionStory {...args} />,
  args: {
    ...baseArgs,
    activeAiProvider: 'openai',
    aiModelOptions: {
      openai: ['gpt-4o-mini', 'gpt-4.1'],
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
    aiTaskModelOverrides: {
      'interview-answer': null,
      'interview-context-resume': 'gpt-4.1',
      'interview-context-job': null,
      'replay-card-review': null,
      'replay-session-review': null,
    },
  },
};

export const TencentAsrCredentialSelection: Story = {
  render: args => <TencentAsrCredentialSelectionStory {...args} />,
  args: {
    ...baseArgs,
    sttCapabilityBindings: [
      createTencentStoryBinding('tencent-sentence', {
        secretsProfileId: 'default',
        credentialId: 'default',
      }),
      createTencentStoryBinding('tencent-sentence', null),
      createTencentStoryBinding('tencent-realtime', {
        secretsProfileId: 'default',
        credentialId: 'default',
      }),
      createTencentStoryBinding('tencent-realtime', null),
    ],
    sttCapabilitySelection: {
      domain: 'stt',
      bindingId: createTencentStoryBinding('tencent-sentence', {
        secretsProfileId: 'default',
        credentialId: 'default',
      }).bindingId,
    },
    byokCredentialSummariesByProvider: {
      ...baseArgs.byokCredentialSummariesByProvider,
      'tencent-asr': [
        {
          credentialId: 'default',
          label: 'tencent-asr',
          displayMask: '****default',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    },
  },
};

export const TencentCredentialEditFlow: Story = {
  render: args => <TencentCredentialEditStory {...args} />,
  args: tencentCredentialEditArgs,
};

export const ErrorState: Story = {
  args: {
    ...baseArgs,
    aiProviderErrors: {
      openai: 'provider_not_configured',
      claude: null,
      aliyun: null,
      ollama: null,
    },
    embeddingProviderErrors: {
      openai: 'provider_not_configured',
      ollama: null,
    },
    byokAddStatus: 'error',
    byokAddErrorMessage: 'Network/service unavailable, retry later.',
  },
};

export const OcrEmpty: Story = {
  args: {
    ...baseArgs,
    textAvailableProviders: [],
    embeddingAvailableProviders: [],
    sttAvailableProviders: [],
  },
};
