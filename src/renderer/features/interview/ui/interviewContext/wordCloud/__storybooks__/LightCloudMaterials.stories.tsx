// 浅色词云材质对照：共享真实词云组件，不复制布局或业务行为。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { OriginalGardenWordCloud } from '../OriginalGardenWordCloud';

/** 材质选项仅决定背景；三版使用相同数据、尺寸与控制参数。 */
const options = [
  {
    value: 'ink',
    title: 'A · 纯白彩墨',
    detail: '无背景雾 · 色彩由文字与节点承担',
  },
  {
    value: 'pearl',
    title: 'B · 珍珠柔光',
    detail: '中心局部柔光 · 周围保持白色',
  },
  { value: 'edge', title: 'C · 边缘天光', detail: '色彩退到边缘 · 中心留白' },
] as const;

/** 统一提取样本；不触发模型请求或修改持久化数据。 */
const sample = {
  name: '周航',
  currentPosition: '后端工程师',
  coreSkills: ['Java', 'Go', 'Redis', 'Kafka', 'MySQL'],
  workExperience: ['系统设计', '稳定性治理'],
  projectExperience: ['服务平台'],
};
const Comparison = ({
  mode = 'light',
}: { /** 深浅对照，材质仅在浅色启用。 */ mode: 'light' | 'dark' }) => (
  <ThemeScope
    preferences={{ mode, accent: 'blue' }}
    className="min-h-screen bg-[var(--ui-surface-base)] p-6 text-[var(--ui-text-primary)]"
  >
    <div className="mx-auto grid max-w-[1800px] grid-cols-1 gap-5 xl:grid-cols-3">
      {options.map(option => (
        <section
          key={option.value}
          className="overflow-hidden rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]"
        >
          <header className="border-b border-[var(--ui-border)] px-5 py-4">
            <h2 className="font-semibold">{option.title}</h2>
            <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
              {option.detail}
            </p>
          </header>
          <OriginalGardenWordCloud
            entity="resume"
            structuredInfo={sample}
            lightTreatment={option.value}
            frame="embedded"
          />
        </section>
      ))}
    </div>
  </ThemeScope>
);
const meta = {
  title: 'Components/InterviewContext/LightCloudMaterials',
  component: Comparison,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Comparison>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ComparisonLight: Story = { args: { mode: 'light' } };
export const DarkUnchanged: Story = { args: { mode: 'dark' } };
