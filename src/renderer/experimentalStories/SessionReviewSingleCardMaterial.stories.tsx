// 已确认实验入口直接复用正式组件，避免后续出现两套视觉实现。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CandidateSessionReviewInsight } from 'renderer/features/interview/ui/reviewInsights/CandidateSessionReviewInsight';
import { EMPTY_CARD_DISPLAY_MODEL } from 'renderer/features/interview/ui/reviewInsights/__storybooks__/singleCardStateFixtures';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import 'renderer/features/interview/ui/reviewInsights/reviewInsightHierarchy.css';

/** 保留历史 Story 地址；这些入口现在共用正式确认版。 */
type SessionReviewVisualVariant =
  | 'production'
  | 'single-card'
  | 'integrated-diagnosis'
  | 'next-section-polished';
const ACTION_CLASS =
  'rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-xs font-medium text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-neutral-hover)]';
const SessionReviewSingleCardMaterial = ({
  variant,
}: { variant: SessionReviewVisualVariant }) => (
  <main
    data-session-review-visual-experiment
    data-confirmed-preview={variant}
    style={{
      height: '100vh',
      overflow: 'auto',
      padding: '20px clamp(12px, 2.2vw, 32px) 48px',
      background: 'var(--background)',
      scrollbarGutter: 'stable',
    }}
  >
    <section
      data-session-review-card
      className="rounded-lg border border-[var(--ui-review-area-session-border)] bg-[var(--ui-review-area-session-surface)]"
    >
      <CandidateSessionReviewInsight
        displayModel={EMPTY_CARD_DISPLAY_MODEL}
        headerAction={
          <button className={ACTION_CLASS} type="button">
            重新生成整轮
          </button>
        }
        review={candidateSessionReviewReadyFixture}
        status="ready"
        title="整轮复盘"
      />
    </section>
  </main>
);
const meta = {
  title: 'Experimental/Session Review/Single Card Visual Language',
  component: SessionReviewSingleCardMaterial,
  args: { variant: 'single-card' },
  argTypes: {
    variant: {
      control: 'radio',
      options: [
        'production',
        'single-card',
        'integrated-diagnosis',
        'next-section-polished',
      ],
      labels: {
        production: '生产视觉基线',
        'single-card': '单题复盘材质',
        'integrated-diagnosis': '当前维度诊断整轮布局',
        'next-section-polished': '趋势与杠杆局部优化',
      },
    },
  },
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'dark' },
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'mint',
        }}
        className="min-h-screen bg-[var(--background)] text-[var(--foreground)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof SessionReviewSingleCardMaterial>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：生产布局和生产材质，用作同一数据下的对照基线。 */
export const ProductionBaseline: Story = {
  name: '对照 · 当前生产视觉',
  args: { variant: 'production' },
};

/** 中文：顺序、卡片内容和图表语义不变，只应用单题复盘的精致统一材质。 */
export const SingleCardVisualLanguage: Story = {
  name: '实验 · 单题复盘视觉语言',
  args: { variant: 'single-card' },
};

/** 中文：将新三栏诊断卡放入完整整轮报告，替换重复的阶段变化和旧诊断块。 */
export const IntegratedCurrentDimensionDiagnosis: Story = {
  name: '实验 · 当前维度诊断整轮布局',
  args: { variant: 'integrated-diagnosis' },
};

/** 中文：在整轮诊断实验基础上，仅优化趋势与杠杆图表区域。 */
export const IntegratedNextSectionPolished: Story = {
  name: '实验 · 趋势与杠杆局部优化',
  args: { variant: 'next-section-polished' },
};
