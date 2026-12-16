import type { Meta, StoryObj } from '@storybook/react-vite';
import { JourneyInteractive } from './JourneyInteractive';

const meta = {
  title: 'Video Baselines/Interview/Journey v1 Interactive',
  component: JourneyInteractive,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof JourneyInteractive>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 顶部阶段条 + 真实状态机，可点击走完整旅程；供人工体验，非帧驱动。 */
export const Playable: Story = {};
