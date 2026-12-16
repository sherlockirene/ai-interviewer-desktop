// 面试官单题评分的完整 Storybook 状态与视觉边界矩阵。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { InterviewerCardReviewInsight } from '../InterviewerCardReviewInsight';
import {
  REVIEW_ACTION_BUTTON_CLASS,
  REVIEW_ACTION_SECONDARY_BUTTON_CLASS,
} from '../ReviewRecoveryActions';
import {
  buildDimensionEvidence,
  buildInterviewerCardDisplayModel,
  interviewerCardAssessmentFixtures,
} from './singleCardReadyFixtures';
import { EMPTY_CARD_DISPLAY_MODEL } from './singleCardStateFixtures';

type InterviewerVisualState =
  | 'ready'
  | 'generating'
  | 'stale'
  | 'scoring-incomplete'
  | 'insight-incomplete'
  | 'empty'
  | 'error';

/** 面试官单题 Story 的可控展示参数。 */
interface InterviewerCardStoryProps {
  /** 选择高、中或低分的正式契约 fixture。 */
  scoreLevel: 'high' | 'medium' | 'low';
  /** 切换评分主体的 ready、生成、降级、空态与错误状态。 */
  visualState: InterviewerVisualState;
  /** 控制下一题草稿的生成、成功或错误状态。 */
  nextQuestionState: 'generating' | 'ready' | 'error';
  /** normal 使用正式宽度，narrow 固定为 380px。 */
  layout: 'normal' | 'narrow';
  /** normal 使用生产文案，long 验证中英文长文本换行。 */
  contentVariant: 'normal' | 'long';
  /** default 使用真实分差，balanced 验证各维度接近的轮廓。 */
  radarShape: 'default' | 'balanced';
}

const STORY_TEXT = {
  cancelAssessment: '取消评分',
  cancelQuestion: '取消换题',
  changeQuestion: '换题',
  confirmQuestion: '确认下一题',
  empty: '当前卡片没有可用于评分的实际回答。',
  error: '评分生成失败，请重试。',
  nextQuestionError: '下一题生成失败，可以单独重试换题。',
  regenerateAssessment: '重新评分',
  retryAssessment: '重试评分',
  retryQuestion: '重试换题',
  title: '单题评分',
};

/** 根据 Story 控件生成不会修改共享 fixture 的展示副本。 */
const buildInterviewerStoryFixture = (
  /** 高、中或低分档位。 */
  scoreLevel: InterviewerCardStoryProps['scoreLevel'],
  /** 是否改成五维接近的雷达轮廓。 */
  radarShape: InterviewerCardStoryProps['radarShape'],
  /** 是否扩展为中英文长文本。 */
  contentVariant: InterviewerCardStoryProps['contentVariant']
) => {
  const fixture = structuredClone(
    interviewerCardAssessmentFixtures[scoreLevel]
  );
  if (radarShape === 'balanced') {
    const scores = [72, 70, 71, 69, 70];
    for (const [index, item] of Object.values(
      fixture.output.assessment.dimensions
    ).entries()) {
      item.score = scores[index] ?? 70;
    }
    fixture.derived = { scoreBand: '部分命中', totalScore: 70 };
  }
  if (contentVariant === 'long') {
    fixture.output.assessment.summary =
      'This deliberately long bilingual assessment validates dense decision text without hiding evidence. 这段较长的中文评分结论用于检查窄窗口换行、操作按钮稳定性和可选择文本。';
    fixture.output.nextQuestion.questionText =
      'Please walk through a decision made with incomplete information, including the reversible boundary, fallback plan, measurable outcome, and what you would change now？请同时说明当时最关键的信息缺口。';
  }
  return fixture;
};

/** 从正式契约与状态控件渲染面试官单题。 */
const InterviewerCardStory = ({
  scoreLevel,
  visualState,
  nextQuestionState,
  layout,
  contentVariant,
  radarShape,
}: InterviewerCardStoryProps) => {
  const fixture = buildInterviewerStoryFixture(
    scoreLevel,
    radarShape,
    contentVariant
  );
  const assessment = fixture.output.assessment;
  if (visualState === 'scoring-incomplete') {
    (assessment.dimensions as Partial<typeof assessment.dimensions>).clarity =
      undefined;
  }
  const usesReadyLayout = [
    'ready',
    'stale',
    'scoring-incomplete',
    'insight-incomplete',
  ].includes(visualState);
  const status =
    visualState === 'scoring-incomplete' || visualState === 'insight-incomplete'
      ? 'partial'
      : visualState;
  const displayModel =
    visualState === 'scoring-incomplete' ||
    visualState === 'empty' ||
    visualState === 'error'
      ? EMPTY_CARD_DISPLAY_MODEL
      : buildInterviewerCardDisplayModel(fixture);
  const assessmentAction =
    visualState === 'generating'
      ? STORY_TEXT.cancelAssessment
      : visualState === 'error'
        ? STORY_TEXT.retryAssessment
        : STORY_TEXT.regenerateAssessment;
  const nextQuestionAction =
    nextQuestionState === 'generating' ? (
      <button className={REVIEW_ACTION_SECONDARY_BUTTON_CLASS} type="button">
        {STORY_TEXT.cancelQuestion}
      </button>
    ) : nextQuestionState === 'error' ? (
      <button className={REVIEW_ACTION_SECONDARY_BUTTON_CLASS} type="button">
        {STORY_TEXT.retryQuestion}
      </button>
    ) : (
      <>
        <button className={REVIEW_ACTION_SECONDARY_BUTTON_CLASS} type="button">
          {STORY_TEXT.changeQuestion}
        </button>
        <button className={REVIEW_ACTION_BUTTON_CLASS} type="button">
          {STORY_TEXT.confirmQuestion}
        </button>
      </>
    );

  return (
    <div
      className={layout === 'narrow' ? 'mx-auto w-[380px] max-w-full' : ''}
      data-single-card-story-layout={layout}
    >
      <InterviewerCardReviewInsight
        assessmentErrorMessage={
          visualState === 'error' ? STORY_TEXT.error : undefined
        }
        assessmentModel={displayModel}
        assessmentOutput={usesReadyLayout ? assessment : undefined}
        assessmentStatus={status}
        cardContext={{ order: 3, questionTitle: '缓存一致性设计' }}
        competencySignals={usesReadyLayout ? assessment.competencySignals : []}
        decision={
          usesReadyLayout
            ? {
                action: assessment.suggestedDecision,
                rationale: assessment.decisionRationale,
              }
            : undefined
        }
        dimensionEvidence={
          usesReadyLayout && visualState !== 'scoring-incomplete'
            ? buildDimensionEvidence(assessment.dimensions)
            : []
        }
        derived={
          usesReadyLayout
            ? visualState === 'scoring-incomplete'
              ? { scoreBand: fixture.derived.scoreBand }
              : fixture.derived
            : undefined
        }
        emptyMessage={visualState === 'empty' ? STORY_TEXT.empty : undefined}
        headerAction={
          <button
            className={REVIEW_ACTION_SECONDARY_BUTTON_CLASS}
            type="button"
          >
            {assessmentAction}
          </button>
        }
        incompleteState={
          visualState === 'scoring-incomplete'
            ? { completeness: 72, kind: 'scoring' }
            : visualState === 'insight-incomplete'
              ? { completeness: 60, kind: 'insight' }
              : undefined
        }
        missingSections={
          visualState === 'insight-incomplete'
            ? ['dimension-detail', 'decision-signals']
            : undefined
        }
        nextQuestionAction={usesReadyLayout ? nextQuestionAction : undefined}
        nextQuestionDraft={
          usesReadyLayout && nextQuestionState === 'ready'
            ? fixture.output.nextQuestion
            : undefined
        }
        nextQuestionErrorMessage={
          usesReadyLayout && nextQuestionState === 'error'
            ? STORY_TEXT.nextQuestionError
            : undefined
        }
        nextQuestionStatus={nextQuestionState}
        riskFlags={usesReadyLayout ? assessment.riskFlags : []}
        title={STORY_TEXT.title}
      />
    </div>
  );
};

const meta = {
  argTypes: {
    contentVariant: { control: 'select', options: ['normal', 'long'] },
    layout: { control: 'select', options: ['normal', 'narrow'] },
    nextQuestionState: {
      control: 'select',
      options: ['generating', 'ready', 'error'],
    },
    radarShape: { control: 'select', options: ['default', 'balanced'] },
    scoreLevel: { control: 'select', options: ['high', 'medium', 'low'] },
    visualState: {
      control: 'select',
      options: [
        'ready',
        'generating',
        'stale',
        'scoring-incomplete',
        'insight-incomplete',
        'empty',
        'error',
      ],
    },
  },
  args: {
    contentVariant: 'normal',
    layout: 'normal',
    nextQuestionState: 'ready',
    radarShape: 'default',
    scoreLevel: 'medium',
    visualState: 'ready',
  },
  component: InterviewerCardStory,
  decorators: [
    Story => (
      <div className="min-h-screen w-full bg-[var(--ui-surface-base)] p-6">
        <section
          className="mx-auto w-full max-w-[1600px] rounded-xl border border-[var(--ui-review-area-single-border)] bg-[var(--ui-review-area-single-surface)]"
          data-card-review-card
        >
          <Story />
        </section>
      </div>
    ),
  ],
  title: 'Renderer/Interview/SingleCardReady/Interviewer',
} satisfies Meta<typeof InterviewerCardStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const Generating: Story = { args: { visualState: 'generating' } };
export const Stale: Story = { args: { visualState: 'stale' } };
export const ScoringIncomplete: Story = {
  args: { visualState: 'scoring-incomplete' },
};
export const InsightIncomplete: Story = {
  args: { visualState: 'insight-incomplete' },
};
export const NoAnswer: Story = { args: { visualState: 'empty' } };
export const GenerationError: Story = { args: { visualState: 'error' } };
export const NextQuestionGenerating: Story = {
  args: { nextQuestionState: 'generating' },
};
export const NextQuestionError: Story = {
  args: { nextQuestionState: 'error' },
};
export const Narrow: Story = { args: { layout: 'narrow' } };
export const LongContent: Story = { args: { contentVariant: 'long' } };
export const BalancedRadar: Story = { args: { radarShape: 'balanced' } };
export const ReducedMotion: Story = {
  parameters: { chromatic: { pauseAnimationAtEnd: true } },
};
