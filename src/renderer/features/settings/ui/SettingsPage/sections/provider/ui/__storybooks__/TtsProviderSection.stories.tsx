/** 中文：正式 TTS 设置组件的三来源、加载与资源缺失状态。 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { buildTtsSettingsState } from 'renderer/features/settings/model/ttsSettingsModel';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { TtsProviderSection } from '../TtsProviderSection';

const settings = structuredClone(DEFAULT_SETTINGS);
settings.serverManagedProvidersByDomain.tts = ['aliyun'];
settings.capabilityModelCatalogs = {
  tts: {
    aliyun: {
      server: ['qwen3-tts-flash'],
      byok: {
        [createCapabilityCredentialKey({
          secretsProfileId: 'default',
          credentialId: 'demo-key',
        })]: ['qwen3-tts-flash'],
      },
    },
  },
};
const createState = (localReady = true, loading = false) => ({
  ...buildTtsSettingsState({
    settings,
    summaries: {
      aliyun: [
        {
          credentialId: 'demo-key',
          label: 'DashScope',
          displayMask: '****1234',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    },
    drafts: {},
    localStatusByService: {
      'local-kokoro:kokoro-v1_1': {
        ready: localReady,
        resourceVersion: 'v1.1-zh-fp32',
      },
    },
    localLoading: loading,
    loadingKeys: new Set(),
    runtimeServiceKeys: ['aliyun:qwen-tts', 'local-kokoro:kokoro-v1_1'],
  }),
  onSourceChange: () => undefined,
  onCredentialChange: () => undefined,
  onModelChange: () => undefined,
  onVoiceChange: () => undefined,
  preview: {
    key: null as string | null,
    status: 'idle' as const,
    onPreview: () => undefined,
    onStop: () => undefined,
  },
  onSelect: () => undefined,
  onRefresh: () => undefined,
});
const meta = {
  title: 'Settings/TTS Providers',
  component: TtsProviderSection,
  args: {
    state: createState(),
    onCredentialEdit: async () => true,
    onCredentialDelete: async () => undefined,
    onProviderRemove: async () => undefined,
  },
} satisfies Meta<typeof TtsProviderSection>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ByokAndLocal: Story = {};
export const Loading: Story = { args: { state: createState(false, true) } };
export const MissingLocalResources: Story = {
  args: { state: createState(false) },
};
export const Server: Story = {
  args: {
    state: {
      ...createState(),
      cards: createState().cards.map(card =>
        card.providerId === 'aliyun'
          ? { ...card, source: 'server', credentialId: '', selected: true }
          : card
      ),
    },
  },
};
export const MissingModels: Story = {
  args: {
    state: {
      ...createState(),
      cards: createState().cards.map(card =>
        card.source === 'byok'
          ? {
              ...card,
              model: '',
              modelOptions: [],
              canSelect: false,
              status: 'models_missing',
            }
          : card
      ),
    },
  },
};
export const CredentialUnavailable: Story = {
  args: {
    state: {
      ...createState(),
      cards: createState().cards.map(card =>
        card.source === 'byok'
          ? { ...card, canSelect: false, status: 'unavailable' }
          : card
      ),
    },
  },
};

export const LocalOnly: Story = {
  args: {
    state: {
      ...createState(),
      cards: createState().cards.filter(card => card.source === 'local'),
    },
  },
};
export const SelectedLocal: Story = {
  args: {
    state: {
      ...createState(),
      cards: createState().cards.map(card => ({
        ...card,
        selected: card.source === 'local',
      })),
    },
  },
};
export const PreviewPlaying: Story = {
  args: {
    state: {
      ...createState(),
      preview: {
        ...createState().preview,
        key: JSON.stringify(['local-kokoro', 'kokoro-v1_1']),
        status: 'playing',
      },
    },
  },
};
export const PreviewError: Story = {
  args: {
    state: {
      ...createState(),
      preview: {
        ...createState().preview,
        key: JSON.stringify(['local-kokoro', 'kokoro-v1_1']),
        status: 'error',
      },
    },
  },
};
/** 中文：官方样音沿用相同试听控制，Story 不访问网络或收费接口。 */
export const OfficialSamplePlaying: Story = {
  args: {
    state: {
      ...createState(),
      preview: {
        ...createState().preview,
        key:
          createState().cards.find(card => card.providerId === 'aliyun')?.key ??
          null,
        status: 'playing',
      },
    },
  },
};
