import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReviewPlanWorkspaceBaseline } from './ReviewPlanWorkspaceBaseline';
import { ReviewPlanWorkspaceInteractive } from './ReviewPlanWorkspaceInteractive';
import { REVIEW_PLAN_WORKSPACE_STATES } from './reviewPlanWorkspaceStates';

const meta = {
  title: 'Video Baselines/Review Plan/Workspace v1',
  component: ReviewPlanWorkspaceBaseline,
  parameters: { layout: 'fullscreen' },
  args: { stateId: 'overview-initial' },
  argTypes: {
    stateId: { control: 'select', options: REVIEW_PLAN_WORKSPACE_STATES },
  },
} satisfies Meta<typeof ReviewPlanWorkspaceBaseline>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 9 个批准状态的统一入口；通过 Controls 切换 stateId，供视频帧驱动。 */
export const Baseline: Story = {};

/** 顶部阶段条 + 真实状态机，可点击走完整复习旅程；供人工体验，非帧驱动。 */
export const Interactive: StoryObj<typeof ReviewPlanWorkspaceInteractive> = {
  render: () => <ReviewPlanWorkspaceInteractive />,
};
