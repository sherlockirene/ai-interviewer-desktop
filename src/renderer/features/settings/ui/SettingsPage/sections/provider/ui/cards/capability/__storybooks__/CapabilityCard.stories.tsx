/** 中文：正式基础卡片的模块组合验收，不连接真实凭据、计费或下载。 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CapabilityCard } from '../CapabilityCard';
import type {
  CapabilityCardCopy,
  CapabilityCardView,
} from '../capabilityCardTypes';
import { useCapabilityCardCopy } from '../useCapabilityCardCopy';

const view: CapabilityCardView = {
  id: 'neutral-local-resource',
  domain: 'ocr',
  title: 'OCR',
  sourceOptions: [{ value: 'local', label: 'Local' }],
  selection: { selected: false, visible: true, disabled: true },
  fields: [],
  access: {
    kind: 'local',
    deployment: {
      phase: 'missing',
      status: { label: 'Not deployed', tone: 'neutral' },
      sizeLabel: '30 MiB',
      actions: [
        {
          id: 'download',
          label: 'Download',
          variant: 'primary',
          icon: 'download',
        },
      ],
    },
  },
};
const meta = {
  title: 'Components/SettingsPage/CapabilityCard',
  component: CapabilityCard,
  args: { view, copy: {} as CapabilityCardCopy, onIntent: () => undefined },
  decorators: [
    Story => {
      const copy = useCapabilityCardCopy();
      return (
        <div style={{ maxWidth: 420, padding: 16 }}>
          <Story args={{ copy }} />
        </div>
      );
    },
  ],
} satisfies Meta<typeof CapabilityCard>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MissingResource: Story = {};
export const Selected: Story = {
  args: {
    view: {
      ...view,
      selection: { selected: true, visible: true },
      access: {
        kind: 'local',
        deployment: {
          phase: 'ready',
          status: { label: 'Ready', tone: 'success' },
          sizeLabel: '30 MiB',
          actions: [
            {
              id: 'delete',
              label: 'Delete',
              variant: 'quiet',
              icon: 'trash',
              destructive: true,
            },
          ],
        },
      },
    },
  },
};
