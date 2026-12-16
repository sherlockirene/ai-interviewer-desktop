// 同源词云视觉对照；只使用示例提取数据，不触发业务请求。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { InterviewContextWordCloudPanel } from '../InterviewContextWordCloudPanel';

const Preview = ({
  mode,
  accent = 'blue',
  appearance = 'classic',
}: {
  mode: 'light' | 'dark';
  accent?: 'blue' | 'mint' | 'violet';
  appearance?: 'classic' | 'editorial' | 'art' | 'original-garden';
}) => (
  <ThemeScope
    preferences={{ mode, accent }}
    className="min-h-screen bg-[var(--ui-surface-base)] p-8 text-[var(--ui-text-primary)]"
  >
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-5 md:grid-cols-2">
      <div className="overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]">
        <h2 className="border-b border-[var(--ui-border)] px-6 py-5 font-semibold">
          简历要点
        </h2>
        <InterviewContextWordCloudPanel
          entity="resume"
          appearance={appearance}
          frame="embedded"
          structuredInfo={{
            name: '周航',
            currentPosition: '后端开发工程师',
            yearsOfExperience: '4年',
            coreSkills: ['Java', 'Go', 'Redis', 'Kafka', 'Kubernetes', 'MySQL'],
            workExperience: ['高并发治理', '可观测性建设'],
            projectExperience: ['负责内容分发核心链路', '推进稳定性与容量治理'],
          }}
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]">
        <h2 className="border-b border-[var(--ui-border)] px-6 py-5 font-semibold">
          岗位要求
        </h2>
        <InterviewContextWordCloudPanel
          entity="job"
          appearance={appearance}
          frame="embedded"
          structuredInfo={{
            position: '后端开发工程师',
            company: '某B',
            requiredSkills: ['Java', 'Redis', 'MySQL', '系统设计'],
            experience: '3-5年',
          }}
        />
      </div>
    </div>
  </ThemeScope>
);

const meta = {
  title: 'Components/InterviewContext/QuietWordCloud',
  component: Preview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Preview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Light: Story = { args: { mode: 'light' } };
export const Dark: Story = { args: { mode: 'dark' } };
export const OriginalGardenLight: Story = {
  args: { mode: 'light', appearance: 'original-garden' },
};
export const OriginalGardenDark: Story = {
  args: { mode: 'dark', appearance: 'original-garden' },
};
export const EditorialLight: Story = {
  args: { mode: 'light', appearance: 'editorial' },
};
export const EditorialDark: Story = {
  args: { mode: 'dark', appearance: 'editorial' },
};
export const EditorialMint: Story = {
  args: { mode: 'light', accent: 'mint', appearance: 'editorial' },
};
export const EditorialViolet: Story = {
  args: { mode: 'dark', accent: 'violet', appearance: 'editorial' },
};
export const ArtLight: Story = { args: { mode: 'light', appearance: 'art' } };
export const ArtDark: Story = { args: { mode: 'dark', appearance: 'art' } };
export const ArtMint: Story = {
  args: { mode: 'light', accent: 'mint', appearance: 'art' },
};
export const ArtViolet: Story = {
  args: { mode: 'dark', accent: 'violet', appearance: 'art' },
};
