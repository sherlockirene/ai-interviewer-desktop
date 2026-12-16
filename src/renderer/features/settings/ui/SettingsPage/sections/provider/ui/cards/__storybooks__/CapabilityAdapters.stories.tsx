/** 中文：正式来源适配组件的最小验收，所有业务动作均为空回调。 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { LocalResourceCapabilityCard } from '../LocalResourceCapabilityCard';
import { RemoteCapabilityProviderCard } from '../RemoteCapabilityProviderCard';
import { useCapabilityCardCopy } from '../capability/useCapabilityCardCopy';
import type { RemoteCapabilityProviderCardProps } from '../remoteCapabilityCardProps';

/** 中文：固定文本域，避免 Storybook 将来源适配判别联合求成交叉类型。 */
function RemoteCardStory(
  props: Omit<RemoteCapabilityProviderCardProps, 'domain' | 'tts'>
) {
  return <RemoteCapabilityProviderCard {...props} domain="ai" />;
}

const meta = {
  title: 'Components/SettingsPage/CapabilityAdapters',
  component: RemoteCardStory,
  args: {
    providerId: 'fixture',
    providerName: 'Provider',
    text: SETTINGS_PAGE_TEXT.providerSettings.available,
    isSelected: false,
    source: 'byok',
    sourceCapabilities: { byok: true, server: true },
    modelOptions: ['model-a', 'model-b'],
    selectedModel: 'model-a',
    byokKeySummaries: [
      {
        credentialId: 'fixture-key',
        label: 'Account',
        displayMask: '•••• 1234',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    selectedByokKeyId: 'fixture-key',
    selectedByokSecretsProfileId: 'fixture-profile',
    lastValidatedAt: null,
    errorCode: null,
    availableCardBase: '',
    availableCardSelected: '',
    onSourceChange: () => undefined,
    onModelChange: () => undefined,
    onByokKeySelect: () => undefined,
    onByokKeyDelete: () => undefined,
    onSelect: () => undefined,
    onRemove: () => undefined,
  },
  decorators: [
    Story => (
      <div style={{ maxWidth: 420, padding: 16 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RemoteCardStory>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Byok: Story = {};
export const Server: Story = { args: { source: 'server' } };
export const LocalResource: Story = {
  render: () => {
    const copy = useCapabilityCardCopy();
    return (
      <LocalResourceCapabilityCard
        copy={copy}
        view={{
          id: 'local-fixture',
          domain: 'ocr',
          title: 'OCR',
          sourceOptions: [{ value: 'local', label: 'Local' }],
          selection: { selected: false, visible: false },
          fields: [],
          access: {
            kind: 'local',
            deployment: {
              phase: 'missing',
              status: { tone: 'neutral', label: 'Not deployed' },
              sizeLabel: '30 MiB',
              actions: [],
            },
          },
        }}
        onIntent={() => undefined}
      />
    );
  },
};
