// 使用正式评分图表和正式主题作用域验证真实 SVG 色值，不复制图表 UI。
import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { ThemeScope } from '../../../theme/ThemeScope';
import { ScoreBarChart } from '../ScoreBarChart';
import { ScoreGaugeChart } from '../ScoreGaugeChart';
import { ScoreRingChart } from '../ScoreRingChart';

/** 预览参数只决定外观，不写入正式偏好。 */
interface PreviewProps {
  /** 明暗外观。 */
  mode: 'light' | 'dark';
  /** 缺失数据状态。 */
  missing: boolean;
}
/** 固定评分涵盖全部四档，主题切换不会重新生成数据。 */
const ITEMS = [
  { id: 'gap', label: '证据完整性', value: 50 },
  { id: 'partial', label: '边界分析', value: 65 },
  { id: 'good', label: '问题理解', value: 80 },
  { id: 'strong', label: '表达清晰度', value: 95 },
];
function ChartThemePreview({ mode, missing }: PreviewProps) {
  const [active, setActive] = React.useState('good');
  const [displayMode, setDisplayMode] = React.useState(mode);
  React.useEffect(() => setDisplayMode(mode), [mode]);
  return (
    <ThemeScope
      preferences={{ mode: displayMode, accent: 'mint' }}
      className="min-h-screen bg-[var(--ui-surface-base)] p-8 text-[var(--ui-text-primary)]"
    >
      <main className="mx-auto max-w-3xl space-y-6">
        <header>
          <h1 className="text-xl font-semibold">回答质量</h1>
          <p className="mt-2 text-sm text-[var(--ui-text-secondary)]">
            真实评分组件 · 四档语义色 · 切换主题保留当前维度
          </p>
          <button
            type="button"
            className="mt-3 rounded-md border border-[var(--ui-border)] px-3 py-1.5 text-sm hover:bg-[var(--ui-neutral-hover)]"
            onClick={() =>
              setDisplayMode(current =>
                current === 'light' ? 'dark' : 'light'
              )
            }
          >
            {displayMode === 'light' ? '切换为深色' : '切换为浅色'}
          </button>
        </header>
        <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-6">
          <h2 className="mb-4 text-sm font-medium">评分概览</h2>
          <div className="grid items-center gap-8 sm:grid-cols-2">
            <ScoreGaugeChart
              ariaLabel="综合评分"
              label="综合评分"
              value={missing ? undefined : 80}
            />
            <ScoreRingChart
              ariaLabel="维度评分"
              activeItemId={active}
              items={
                missing
                  ? ITEMS.map(item => ({ ...item, value: undefined }))
                  : ITEMS
              }
              onSelect={setActive}
            />
          </div>
        </section>
        <section className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-6">
          <h2 className="mb-4 text-sm font-medium">维度明细</h2>
          <ScoreBarChart
            ariaLabel="分数明细"
            items={missing ? [] : ITEMS}
            height={144}
          />
        </section>
      </main>
    </ThemeScope>
  );
}
const meta = {
  title: 'Components/Theme/ProductionCharts',
  component: ChartThemePreview,
  parameters: { layout: 'fullscreen' },
  args: { mode: 'light', missing: false },
} satisfies Meta<typeof ChartThemePreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Light: Story = {};
export const Dark: Story = { args: { mode: 'dark' } };
export const Missing: Story = { args: { missing: true } };
