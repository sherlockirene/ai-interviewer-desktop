// E06 独立 Storybook 分组：产品定格与交互阶段都由本集自己的 Story 提供。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ByokBaseline } from './ByokBaseline';
import { ByokInteractive } from './ByokInteractive';
import { BYOK_STORY_STAGES } from './byokStoryStages';

const meta = {
  title: 'Video Baselines/E06 · BYOK v1',
  component: ByokBaseline,
  parameters: { layout: 'fullscreen' },
  args: { stage: 'byok-hook' },
  argTypes: {
    stage: { control: 'select', options: BYOK_STORY_STAGES },
  },
} satisfies Meta<typeof ByokBaseline>;

export default meta;
type Story = StoryObj<typeof meta>;

/** E06 所有确定性画面状态。 */
export const Baseline: Story = {};

/** E06 自有阶段导航，可逐步检查设置、实时转写和用量证明。 */
export const Interactive: StoryObj<typeof ByokInteractive> = {
  render: () => <ByokInteractive autoPlayOnMount />,
};
