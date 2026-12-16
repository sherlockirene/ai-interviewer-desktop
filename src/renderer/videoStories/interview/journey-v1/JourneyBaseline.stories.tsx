import type { Meta, StoryObj } from '@storybook/react-vite';
import { JourneyBaseline } from './JourneyBaseline';
import { JOURNEY_PHASES } from './state';

const meta = {
  title: 'Video Baselines/Interview/Journey v1',
  component: JourneyBaseline,
  parameters: { layout: 'fullscreen' },
  args: { stateId: 'home' },
  argTypes: {
    stateId: { control: 'select', options: JOURNEY_PHASES },
  },
} satisfies Meta<typeof JourneyBaseline>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 13 个批准状态的统一入口；通过 Controls 切换状态。 */
export const ApprovedStates: Story = {};
