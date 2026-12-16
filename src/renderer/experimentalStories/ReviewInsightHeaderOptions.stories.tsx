// 中文：比较四类复盘/评分报告的标题、完整度环与吸顶排列。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SingleCardResultCompleteness } from 'renderer/features/interview/ui/reviewInsights/SingleCardResultCompleteness';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import './reviewInsightHeaderOptions.css';

type HeaderLayout = 'balanced' | 'separated' | 'compact';

interface HeaderSample {
  id: string;
  perspective: string;
  scope: string;
  title: string;
  context: string;
  completeness: number;
  sessionCount?: { value: string; label: string };
  action: string;
  priority?: string;
  bodyTitle: string;
  bodyCopy: string;
}

const samples: HeaderSample[] = [
  {
    id: 'candidate-card',
    perspective: '面试者视角',
    scope: '单题',
    title: '单题复盘',
    context: 'Q3 · 缓存失效时，如何保证数据一致性？',
    completeness: 100,
    action: '重新生成复盘',
    priority: '高优先级',
    bodyTitle: '复盘结论',
    bodyCopy:
      '回答抓住缓存一致性的核心，但还可以补充失效策略的边界和可观测指标。',
  },
  {
    id: 'candidate-session',
    perspective: '面试者视角',
    scope: '整轮',
    title: '整轮复盘报告',
    context: '本轮共 9 题 · 已复盘 8 题',
    completeness: 100,
    sessionCount: { value: '8 / 9', label: '已复盘题目' },
    action: '重新生成整轮',
    bodyTitle: '本轮学习建议',
    bodyCopy: '优先巩固证据表达与复杂场景拆解，再回看跨题稳定性和薄弱维度。',
  },
  {
    id: 'interviewer-card',
    perspective: '面试官视角',
    scope: '单题',
    title: '单题评分',
    context: 'Q3 · 缓存失效时，如何保证数据一致性？',
    completeness: 100,
    action: '重新评分',
    bodyTitle: '评分结论',
    bodyCopy:
      '回答方向正确；当前证据足以支持基础判断，复杂边界仍需要进一步验证。',
  },
  {
    id: 'interviewer-session',
    perspective: '面试官视角',
    scope: '整轮',
    title: '整轮评分报告',
    context: '本轮共 9 题 · 8 题纳入评分',
    completeness: 100,
    sessionCount: { value: '8 / 9', label: '纳入评分题目' },
    action: '重新生成整轮评分',
    bodyTitle: '整轮判断',
    bodyCopy:
      '候选人具备常见工程问题的落地经验；复杂系统边界仍建议进入下一轮验证。',
  },
];

const CompletenessRing = ({ value }: { value: number }) => {
  const progress = Math.max(0, Math.min(100, value));
  return (
    <span className="rhl-ring" data-review-header-ring>
      <SingleCardResultCompleteness completeness={progress} status="ready" />
    </span>
  );
};

const HeaderMetrics = ({
  sample,
  layout,
}: { sample: HeaderSample; layout: HeaderLayout }) => (
  <div className="rhl-header-metrics">
    <div className="rhl-metric rhl-metric--completeness">
      <CompletenessRing value={sample.completeness} />
      <span className="rhl-metric-label">洞察完整度</span>
    </div>
    {sample.sessionCount && layout !== 'separated' ? (
      <div className="rhl-metric rhl-metric--count">
        <strong>{sample.sessionCount.value}</strong>
        <span>{sample.sessionCount.label}</span>
      </div>
    ) : null}
  </div>
);

const Context = ({
  sample,
  external = false,
}: { sample: HeaderSample; external?: boolean }) => (
  <div
    className={`rhl-context${external ? ' rhl-context--external' : ''}`}
    data-review-header-context
  >
    <p>{sample.context}</p>
    {sample.priority ? (
      <span className="rhl-priority">{sample.priority}</span>
    ) : null}
  </div>
);

const PreviewBody = ({ sample }: { sample: HeaderSample }) => (
  <div className="rhl-preview-body">
    <div className="rhl-body-section">
      <span className="rhl-body-eyebrow">报告摘要</span>
      <h4>{sample.bodyTitle}</h4>
      <p>{sample.bodyCopy}</p>
    </div>
    <div className="rhl-body-section">
      <span className="rhl-body-eyebrow">关键观察</span>
      <div className="rhl-observation-row">
        <span>证据覆盖</span>
        <span className="rhl-observation-value">较完整</span>
      </div>
      <div className="rhl-observation-row">
        <span>下一步</span>
        <span>回看具体案例与结果</span>
      </div>
    </div>
    <div className="rhl-body-section">
      <span className="rhl-body-eyebrow">后续内容</span>
      <p>
        继续向下滚动，标题会固定在各自报告卡片顶部，方便长报告中保持当前位置。
      </p>
    </div>
  </div>
);

const PreviewCard = ({
  sample,
  layout,
}: { sample: HeaderSample; layout: HeaderLayout }) => (
  <article
    className="rhl-preview"
    data-review-header-preview={sample.id}
    data-review-header-layout={layout}
  >
    <header className="rhl-header" data-review-header-sticky>
      <div className="rhl-header-copy">
        <div className="rhl-eyebrow">
          <span>{sample.perspective}</span>
          <span aria-hidden="true" className="rhl-eyebrow-dot">
            ·
          </span>
          <span className="rhl-scope">{sample.scope}</span>
        </div>
        <h3>{sample.title}</h3>
        {layout !== 'compact' ? <Context sample={sample} /> : null}
      </div>
      <div className="rhl-header-tools">
        <HeaderMetrics layout={layout} sample={sample} />
        <button data-review-header-action type="button">
          {sample.action}
        </button>
      </div>
    </header>
    {layout === 'compact' ? <Context external sample={sample} /> : null}
    <PreviewBody sample={sample} />
  </article>
);

const layoutCopy: Record<HeaderLayout, { title: string; detail: string }> = {
  balanced: {
    title: 'A · 标题与指标并列',
    detail:
      '标题与题目定位在左，完整度环与操作独立成组；左右留出明确安全间距。',
  },
  separated: {
    title: 'B · 标题、指标、操作分区',
    detail:
      '把洞察度环从标题文字中彻底分离，题目上下文保持连续；环内数字扩大安全留白。',
  },
  compact: {
    title: 'C · 短标题吸顶',
    detail:
      '吸顶区只保留视角、报告标题与指标；题目定位留在正文开头，滚动时标题更轻。',
  },
};

export const ReviewInsightHeaderOptions = ({
  layout,
}: { layout: HeaderLayout }) => (
  <main className="review-header-options" data-review-header-options={layout}>
    <header className="rhl-page-heading">
      <div>
        <p>实验性设计 · 标题与吸顶布局</p>
        <h1>{layoutCopy[layout].title}</h1>
      </div>
      <span>在任一卡片内部滚动，检查标题固定与信息层级</span>
    </header>
    <p className="rhl-option-detail">{layoutCopy[layout].detail}</p>
    <div className="rhl-preview-grid">
      {samples.map(sample => (
        <PreviewCard key={sample.id} layout={layout} sample={sample} />
      ))}
    </div>
  </main>
);

const meta = {
  title: 'Experimental/Review Insight Header Options',
  parameters: {
    layout: 'fullscreen',
    viewport: {
      defaultViewport: 'reviewDesktop',
      viewports: {
        reviewDesktop: {
          name: 'Desktop App · 1600 × 900',
          styles: { width: '1600px', height: '900px' },
          type: 'desktop',
        },
      },
    },
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'blue',
        }}
        className="min-h-screen w-full"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const A_Balanced: Story = {
  render: () => <ReviewInsightHeaderOptions layout="balanced" />,
};

export const B_Separated: Story = {
  render: () => <ReviewInsightHeaderOptions layout="separated" />,
};

export const C_CompactSticky: Story = {
  render: () => <ReviewInsightHeaderOptions layout="compact" />,
};
