// 面试者单卡复盘的完整 Storybook 状态与视觉边界矩阵。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CandidateCardReviewInsight } from '../CandidateCardReviewInsight';
import {
  buildCandidateCardDisplayModel,
  candidateCardReviewFixtures,
} from './singleCardReadyFixtures';
import { EMPTY_CARD_DISPLAY_MODEL } from './singleCardStateFixtures';

type CandidateVisualState =
  | 'ready'
  | 'generating'
  | 'stale'
  | 'scoring-incomplete'
  | 'scoring-unavailable'
  | 'scoring-without-insights'
  | 'insight-incomplete'
  | 'empty'
  | 'error';

/** 面试者单卡 Story 的可控展示参数。 */
interface CandidateCardStoryProps {
  /** 选择高、中或低分的正式契约 fixture。 */
  scoreLevel: 'high' | 'medium' | 'low';
  /** 切换 ready、生成、降级、空态与错误状态。 */
  visualState: CandidateVisualState;
  /** normal 使用正式宽度，narrow 固定为 380px。 */
  layout: 'normal' | 'narrow';
  /** normal 使用生产文案，long 验证中英文长文本换行。 */
  contentVariant: 'normal' | 'long';
  /** default 使用真实分差，balanced 验证各维度接近的轮廓。 */
  radarShape: 'default' | 'balanced';
}

const STORY_TEXT = {
  cancel: '取消生成',
  empty: '当前卡片没有可用于复盘的实际回答。',
  error: '复盘生成失败，请重试。',
  regenerate: '重新生成复盘',
  retry: '重试复盘',
  title: '单题复盘',
};

const ACTION_CLASS =
  'rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs text-zinc-300 hover:bg-white/8 hover:text-zinc-100';

/** 根据 Story 控件生成不会修改共享 fixture 的展示副本。 */
const buildCandidateStoryFixture = (
  /** 高、中或低分档位。 */
  scoreLevel: CandidateCardStoryProps['scoreLevel'],
  /** 是否改成五维接近的雷达轮廓。 */
  radarShape: CandidateCardStoryProps['radarShape'],
  /** 是否扩展为中英文长文本。 */
  contentVariant: CandidateCardStoryProps['contentVariant']
) => {
  const fixture = structuredClone(candidateCardReviewFixtures[scoreLevel]);
  if (radarShape === 'balanced') {
    const scores = [72, 70, 71, 69, 70];
    for (const [index, item] of Object.values(
      fixture.output.dimensions
    ).entries()) {
      item.score = scores[index] ?? 70;
    }
    fixture.derived = { scoreBand: '部分命中', totalScore: 70 };
  }
  if (contentVariant === 'long') {
    fixture.output.overall.summary =
      'This intentionally long bilingual summary validates wrapping without truncating evidence. 这段较长的中文结论用于验证窄窗口下仍能保持信息层级、文本可选择，并且不会挤压重新生成操作。';
    fixture.output.overall.fullRewriteExample = `${fixture.output.overall.fullRewriteExample} I also clarify the decision boundary, fallback plan, and measurable outcome so the answer remains useful in a bilingual interview.`;
  }
  return fixture;
};

/** 从正式契约与状态控件渲染面试者单卡。 */
const CandidateCardStory = ({
  scoreLevel,
  visualState,
  layout,
  contentVariant,
  radarShape,
}: CandidateCardStoryProps) => {
  const fixture = buildCandidateStoryFixture(
    scoreLevel,
    radarShape,
    contentVariant
  );
  if (visualState === 'scoring-incomplete') {
    (
      fixture.output.dimensions as Partial<typeof fixture.output.dimensions>
    ).clarity = undefined;
  }
  if (visualState === 'scoring-unavailable') {
    for (const dimensionId of Object.keys(fixture.output.dimensions) as Array<
      keyof typeof fixture.output.dimensions
    >) {
      delete (
        fixture.output.dimensions as Partial<typeof fixture.output.dimensions>
      )[dimensionId];
    }
  }
  if (visualState === 'scoring-without-insights') {
    for (const dimension of Object.values(fixture.output.dimensions)) {
      (dimension as Partial<typeof dimension>).evidence = undefined;
      (dimension as Partial<typeof dimension>).detail = undefined;
    }
  }
  const usesReadyLayout = [
    'ready',
    'stale',
    'scoring-incomplete',
    'scoring-unavailable',
    'scoring-without-insights',
    'insight-incomplete',
  ].includes(visualState);
  const status =
    visualState === 'scoring-incomplete' ||
    visualState === 'scoring-unavailable' ||
    visualState === 'scoring-without-insights' ||
    visualState === 'insight-incomplete'
      ? 'partial'
      : visualState;
  const displayModel =
    visualState === 'scoring-incomplete' ||
    visualState === 'scoring-unavailable' ||
    visualState === 'scoring-without-insights' ||
    visualState === 'empty' ||
    visualState === 'error'
      ? EMPTY_CARD_DISPLAY_MODEL
      : buildCandidateCardDisplayModel(fixture);
  const actionLabel =
    visualState === 'generating'
      ? STORY_TEXT.cancel
      : visualState === 'error'
        ? STORY_TEXT.retry
        : STORY_TEXT.regenerate;

  return (
    <div
      className={layout === 'narrow' ? 'mx-auto w-[380px] max-w-full' : ''}
      data-single-card-story-layout={layout}
    >
      <CandidateCardReviewInsight
        cardContext={{ order: 3, questionTitle: '跨团队协作冲突处理' }}
        derived={
          usesReadyLayout
            ? visualState === 'scoring-incomplete' ||
              visualState === 'scoring-unavailable'
              ? { scoreBand: fixture.derived.scoreBand }
              : fixture.derived
            : undefined
        }
        displayModel={displayModel}
        emptyMessage={visualState === 'empty' ? STORY_TEXT.empty : undefined}
        errorMessage={visualState === 'error' ? STORY_TEXT.error : undefined}
        headerAction={
          <button className={ACTION_CLASS} type="button">
            {actionLabel}
          </button>
        }
        incompleteState={
          visualState === 'scoring-incomplete' ||
          visualState === 'scoring-unavailable'
            ? {
                completeness: visualState === 'scoring-unavailable' ? 35 : 72,
                kind: 'scoring',
              }
            : visualState === 'scoring-without-insights'
              ? { completeness: 12, kind: 'insight' }
              : visualState === 'insight-incomplete'
                ? { completeness: 60, kind: 'insight' }
                : undefined
        }
        missingSections={
          visualState === 'insight-incomplete'
            ? ['dimension-detail', 'full-rewrite']
            : visualState === 'scoring-without-insights'
              ? ['dimension-detail']
              : undefined
        }
        review={usesReadyLayout ? fixture.output : undefined}
        status={status}
        title={STORY_TEXT.title}
      />
    </div>
  );
};

const meta = {
  argTypes: {
    contentVariant: { control: 'select', options: ['normal', 'long'] },
    layout: { control: 'select', options: ['normal', 'narrow'] },
    radarShape: { control: 'select', options: ['default', 'balanced'] },
    scoreLevel: { control: 'select', options: ['high', 'medium', 'low'] },
    visualState: {
      control: 'select',
      options: [
        'ready',
        'generating',
        'stale',
        'scoring-incomplete',
        'scoring-unavailable',
        'scoring-without-insights',
        'insight-incomplete',
        'empty',
        'error',
      ],
    },
  },
  args: {
    contentVariant: 'normal',
    layout: 'normal',
    radarShape: 'default',
    scoreLevel: 'medium',
    visualState: 'ready',
  },
  component: CandidateCardStory,
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-5">
        <div className="mx-auto max-w-4xl rounded-lg border border-white/8 bg-zinc-900/72 p-4">
          <Story />
        </div>
      </div>
    ),
  ],
  title: 'Renderer/Interview/SingleCardReady/Candidate',
} satisfies Meta<typeof CandidateCardStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const Generating: Story = { args: { visualState: 'generating' } };
export const Stale: Story = { args: { visualState: 'stale' } };
export const ScoringIncomplete: Story = {
  args: { visualState: 'scoring-incomplete' },
};
export const ScoringUnavailable: Story = {
  args: { visualState: 'scoring-unavailable' },
};
export const ScoringWithoutInsights: Story = {
  args: { visualState: 'scoring-without-insights' },
};
export const InsightIncomplete: Story = {
  args: { visualState: 'insight-incomplete' },
};
export const NoAnswer: Story = { args: { visualState: 'empty' } };
export const GenerationError: Story = { args: { visualState: 'error' } };
export const Narrow: Story = { args: { layout: 'narrow' } };
export const LongContent: Story = { args: { contentVariant: 'long' } };
export const BalancedRadar: Story = { args: { radarShape: 'balanced' } };
export const ReducedMotion: Story = {
  parameters: { chromatic: { pauseAnimationAtEnd: true } },
};
