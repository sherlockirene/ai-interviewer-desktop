import type { Meta, StoryObj } from '@storybook/react-vite';
import { PrepStoryBaseline } from './PrepStoryBaseline';
import { PrepStoryInteractive } from './PrepStoryInteractive';
import { PREP_STORY_STATES } from './prepStates';

const meta = {
  title: 'Video Baselines/Prep/Prep v1',
  component: PrepStoryBaseline,
  parameters: { layout: 'fullscreen' },
  args: { stateId: 'night-review' },
  argTypes: {
    stateId: { control: 'select', options: PREP_STORY_STATES },
  },
} satisfies Meta<typeof PrepStoryBaseline>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 10 个批准状态的统一入口（录视频用）；通过 Controls 切换 stateId。 */
export const Baseline: Story = {};

/** 顶部阶段条 + 真实状态机：点击走完「一周前复盘 → 多次训练 → 对比 → 面试」。 */
export const Interactive: StoryObj<typeof PrepStoryInteractive> = {
  render: () => <PrepStoryInteractive />,
};
