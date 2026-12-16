// E05 独立 Storybook 分组：Baseline 与 Interactive 不混入其它正式剧集。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReviewTrainingExamBaseline } from './ReviewTrainingExamBaseline';
import { ReviewTrainingExamInteractive } from './ReviewTrainingExamInteractive';
import { REVIEW_TRAINING_EXAM_STATES } from './reviewTrainingExamStates';

const meta = {
  title: 'Video Baselines/E05 · Review Training Exam v1',
  component: ReviewTrainingExamBaseline,
  parameters: { layout: 'fullscreen' },
  args: { stateId: 'interview-regret' },
  argTypes: {
    stateId: { control: 'select', options: REVIEW_TRAINING_EXAM_STATES },
  },
} satisfies Meta<typeof ReviewTrainingExamBaseline>;

export default meta;
type Story = StoryObj<typeof meta>;

/** E05 全部产品定格状态的帧驱动入口。 */
export const Baseline: Story = {};

/** E05 自有阶段条：人工点击体验从复盘到模拟考试的完整路径。 */
export const Interactive: StoryObj<typeof ReviewTrainingExamInteractive> = {
  render: () => <ReviewTrainingExamInteractive />,
};
