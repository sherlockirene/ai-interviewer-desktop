// E04 正式 Story 入口：同一份独立阶段合同同时提供 Baseline 与 Interactive。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { LiveInterviewGuidanceBaseline } from './LiveInterviewGuidanceBaseline';
import { LiveInterviewGuidanceInteractive } from './LiveInterviewGuidanceInteractive';
import {
  LIVE_INTERVIEW_GUIDANCE_STAGES,
  type LiveInterviewGuidanceStage,
} from './liveInterviewGuidanceStages';

const meta = {
  title: 'Video Baselines/E04 · Live Interview Guidance v1',
  component: LiveInterviewGuidanceBaseline,
  parameters: { layout: 'fullscreen' },
  args: { stage: LIVE_INTERVIEW_GUIDANCE_STAGES[0] },
  argTypes: {
    stage: {
      control: 'select',
      options: LIVE_INTERVIEW_GUIDANCE_STAGES,
    },
  },
} satisfies Meta<typeof LiveInterviewGuidanceBaseline>;

export default meta;
type Story = StoryObj<typeof meta>;

/** E04 十个批准状态的确定性定格入口。 */
export const Baseline: Story = {};

/** E04 专属阶段条：从压力喊话一路走到三题连续追问与双音频回放。 */
export const Interactive: StoryObj<typeof LiveInterviewGuidanceInteractive> = {
  render: () => <LiveInterviewGuidanceInteractive />,
};

export type { LiveInterviewGuidanceStage };
