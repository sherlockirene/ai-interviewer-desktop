// 单题与整轮复盘评分共用标题的四种正式视觉身份。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { REVIEW_ACTION_BUTTON_CLASS } from '../ReviewRecoveryActions';
import { ReviewSectionHeader } from '../ReviewSectionHeader';
import { SingleCardResultCompleteness } from '../SingleCardResultCompleteness';

const completeness = (status: 'ready' | 'stale' | 'partial' | 'generating') => (
  <SingleCardResultCompleteness completeness={86} status={status} />
);

const action = (label: string) => (
  <button className={REVIEW_ACTION_BUTTON_CLASS} type="button">
    {label}
  </button>
);

const ScrollBody = ({ title }: { title: string }) => (
  <div className="space-y-5 px-5 py-4">
    <section className="space-y-2">
      <h4 className="text-sm font-semibold text-[var(--ui-text-primary)]">
        {title}
      </h4>
      <p className="max-w-2xl text-sm leading-6 text-[var(--ui-text-secondary)]">
        标题在内容滚动时保持可见；洞察完整度与操作固定在右侧分区，不重复展示整轮题量。
      </p>
    </section>
    <section className="space-y-2">
      <h4 className="text-sm font-semibold text-[var(--ui-text-primary)]">
        关键观察
      </h4>
      <p className="max-w-2xl text-sm leading-6 text-[var(--ui-text-secondary)]">
        复盘内容继续向下延伸时，用户仍能确认当前视角、报告范围和可用操作。
      </p>
    </section>
    <section className="space-y-2">
      <h4 className="text-sm font-semibold text-[var(--ui-text-primary)]">
        下一步
      </h4>
      <p className="max-w-2xl text-sm leading-6 text-[var(--ui-text-secondary)]">
        标题吸附在所属滚动区域内；离开当前报告卡片时，标题随报告边界自然退出。
      </p>
    </section>
  </div>
);

export const ReviewSectionHeaderMatrix = () => (
  <main className="mx-auto grid max-w-6xl grid-cols-1 gap-4 p-5 lg:grid-cols-2">
    <section
      className="h-[320px] overflow-y-auto rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]"
      data-review-header-scroll-area="candidate-card"
    >
      <ReviewSectionHeader
        action={action('重新生成复盘')}
        context="Q3 · 缓存失效时，如何保证数据一致性？"
        metadata={completeness('ready')}
        perspective="candidate"
        priority="high"
        scope="card"
        status="ready"
      />
      <ScrollBody title="单题复盘 · 复盘结论" />
    </section>
    <section
      className="h-[320px] overflow-y-auto rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]"
      data-review-header-scroll-area="candidate-session"
    >
      <ReviewSectionHeader
        action={action('重新生成整轮')}
        context="本轮共 9 题 · 已聚合 8 题"
        metadata={completeness('stale')}
        perspective="candidate"
        scope="session"
        status="stale"
      />
      <ScrollBody title="整轮复盘报告 · 本轮学习建议" />
    </section>
    <section
      className="h-[320px] overflow-y-auto rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]"
      data-review-header-scroll-area="interviewer-card"
    >
      <ReviewSectionHeader
        action={action('重新评分')}
        context="Q3 · 缓存失效时，如何保证数据一致性？"
        metadata={completeness('partial')}
        perspective="interviewer"
        scope="card"
        status="partial"
      />
      <ScrollBody title="单题评分 · 评分结论" />
    </section>
    <section
      className="h-[320px] overflow-y-auto rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)]"
      data-review-header-scroll-area="interviewer-session"
    >
      <ReviewSectionHeader
        action={action('重新生成整轮评分')}
        context="本轮共 9 题 · 8 题纳入评分"
        metadata={completeness('generating')}
        perspective="interviewer"
        scope="session"
        status="generating"
      />
      <ScrollBody title="整轮评分报告 · 整轮判断" />
    </section>
  </main>
);

const meta = {
  component: ReviewSectionHeaderMatrix,
  decorators: [
    (Story, context) => (
      <ThemeScope
        className="min-h-screen w-full"
        preferences={{
          accent: 'blue',
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
        }}
      >
        <Story />
      </ThemeScope>
    ),
  ],
  parameters: { layout: 'fullscreen' },
  title: 'Renderer/Interview/ReviewInsights/SectionHeader',
} satisfies Meta<typeof ReviewSectionHeaderMatrix>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Matrix: Story = {};
