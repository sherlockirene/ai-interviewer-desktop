// 中心词三方案：使用同源组件、相同提取样本，明暗分别比较。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { InterviewContextWordCloudPanel } from '../InterviewContextWordCloudPanel';
import type { CenteredCloudVariant } from '../centeredLayout';

/** 方案比较仅传展示主题及上下文类型。 */
interface ComparisonProps {
  /** 主题模式。 */ mode: 'light' | 'dark' /** 简历或岗位样本。 */;
  entity: 'resume' | 'job';
}
const OPTIONS: {
  variant: CenteredCloudVariant;
  title: string;
  detail: string;
}[] = [
  { variant: 'nebula', title: '流体星云', detail: '流动色场 · 自然错落' },
  {
    variant: 'constellation',
    title: '立体星群',
    detail: '疏朗层次 · 轻微视差',
  },
  { variant: 'garden', title: '排版花园', detail: '紧凑文字簇 · 舒展呼吸' },
];
const Comparison = ({ mode, entity = 'resume' }: ComparisonProps) => (
  <ThemeScope
    preferences={{ mode, accent: 'blue' }}
    className="min-h-screen bg-[var(--ui-surface-base)] p-6 text-[var(--ui-text-primary)]"
  >
    <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-5 lg:grid-cols-3">
      {OPTIONS.map(option => (
        <section
          key={option.variant}
          className="overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]"
        >
          <header className="border-b border-[var(--ui-border)] px-5 py-4">
            <h2 className="font-semibold">{option.title}</h2>
            <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
              {option.detail}
            </p>
          </header>
          <InterviewContextWordCloudPanel
            entity={entity}
            appearance={option.variant}
            frame="embedded"
            structuredInfo={
              entity === 'resume'
                ? {
                    name: '周航',
                    currentPosition: '后端开发工程师',
                    yearsOfExperience: '4年',
                    coreSkills: [
                      'Java',
                      'Go',
                      'Redis',
                      'Kafka',
                      'Kubernetes',
                      'MySQL',
                    ],
                    workExperience: ['高并发治理', '可观测性建设'],
                    projectExperience: [
                      '负责内容分发核心链路',
                      '推进稳定性与容量治理',
                    ],
                  }
                : {
                    position: '后端开发工程师',
                    company: '某B',
                    requiredSkills: ['Java', 'Redis', 'MySQL', '系统设计'],
                    experience: '3-5年',
                  }
            }
          />
        </section>
      ))}
    </div>
  </ThemeScope>
);
const meta = {
  title: 'Components/InterviewContext/CenteredCloudOptions',
  component: Comparison,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Comparison>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Light: Story = { args: { mode: 'light', entity: 'resume' } };
export const Dark: Story = { args: { mode: 'dark', entity: 'resume' } };
export const JobLight: Story = { args: { mode: 'light', entity: 'job' } };
export const JobDark: Story = { args: { mode: 'dark', entity: 'job' } };
