// 展示正式前后阶段图表在默认与最大字号下的字体继承和排版。
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CSSProperties } from 'react';
import { ThemeScope } from '../../../theme/ThemeScope';
import { StageComparisonChart } from '../StageComparisonChart';

/** 字体适配对照页的外观参数。 */
interface PreviewProps {
  /** 当前预览的明暗主题。 */
  mode: 'light' | 'dark';
  /** 当前预览使用的字体栈。 */
  fontFamily: string;
}

/** 两种字号档位共用的数据，保证比较只来自字体适配。 */
const ITEMS = [
  { id: 'relevance', label: '切题度', before: 73, after: 86 },
  { id: 'reliability', label: '可靠性', before: 71, after: 76 },
  { id: 'completeness', label: '完整度', before: 70, after: 78 },
  { id: 'persuasion', label: '说服力', before: 63, after: 80 },
  { id: 'clarity', label: '清晰度', before: 75, after: 80 },
];

/** 在一个页面并排比较实际图表的默认字号与最大字号。 */
function ChartTypographyPreview({ mode, fontFamily }: PreviewProps) {
  return (
    <ThemeScope
      preferences={{ mode, accent: 'mint' }}
      className="min-h-screen bg-[var(--ui-surface-base)] px-6 py-8 text-[var(--ui-text-primary)] md:px-10"
    >
      <main className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="text-xl font-semibold">图表字体与字号适配</h1>
          <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">
            同一份正式图表组件与数据：左侧默认字号，右侧最大字号（130%）。
          </p>
        </header>
        <div className="grid gap-5 xl:grid-cols-2">
          {([100, 130] as const).map(scale => (
            <section
              className="min-w-0 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-5"
              data-ui-font-scale={scale}
              key={scale}
              style={
                {
                  '--font-sans': fontFamily,
                  '--ui-font-scale': scale / 100,
                } as CSSProperties & {
                  '--font-sans': string;
                  '--ui-font-scale': number;
                }
              }
            >
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-medium">
                  {scale === 100 ? '默认' : '最大'}字号
                </h2>
                <span className="text-xs text-[var(--ui-text-subtle)]">
                  {scale}%
                </span>
              </div>
              <StageComparisonChart
                afterLabel="后半段均分"
                ariaLabel={`${scale}% 字号下的本轮前后段变化`}
                beforeLabel="前半段均分"
                changeLabel="本轮变化"
                height={330}
                items={ITEMS}
              />
            </section>
          ))}
        </div>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Components/Theme/ChartTypography',
  component: ChartTypographyPreview,
  parameters: { layout: 'fullscreen' },
  args: {
    mode: 'dark',
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
  },
  argTypes: {
    mode: { control: 'inline-radio', options: ['light', 'dark'] },
    fontFamily: { control: 'text' },
  },
} satisfies Meta<typeof ChartTypographyPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 深色主题下默认与最大字号的并排对照。 */
export const Dark: Story = {};

/** 浅色主题下默认与最大字号的并排对照。 */
export const Light: Story = { args: { mode: 'light' } };
