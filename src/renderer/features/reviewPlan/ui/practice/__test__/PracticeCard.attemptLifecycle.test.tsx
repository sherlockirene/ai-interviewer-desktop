// 专注复习揭晓前后必须切换为计划进度与历次回答两种明确语义。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import type { ComponentProps, ReactNode } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PracticeCardDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { practiceCardContinuousReadyFixture } from '../__storybooks__/practiceCardReadyFixtures';
import { PracticeCard } from '../PracticeCard';

vi.mock('renderer/features/interview/ui/interviewOverlay/CardViewport', () => ({
  CardViewport: ({
    children,
    showTimeline = true,
    timelineItems,
    timelineLabel,
    timelinePositionLabel,
    onSelectCardIndex,
    contentScrollMode,
  }: {
    children: ReactNode;
    showTimeline?: boolean;
    timelineItems: Array<{ absoluteIndex: number; cardId: string }>;
    timelineLabel: string;
    timelinePositionLabel: string;
    onSelectCardIndex: (index: number) => void;
    contentScrollMode?: 'contained' | 'page';
  }) => (
    <section
      data-content-scroll-mode={contentScrollMode}
      data-shared-card-viewport
    >
      {showTimeline ? (
        <nav
          data-practice-dock={timelineLabel}
          data-practice-dock-position={timelinePositionLabel}
        >
          {timelineItems.map((item, index) => (
            <button
              data-attempt-number={item.absoluteIndex}
              data-select-attempt={item.cardId}
              key={item.cardId}
              onClick={() => onSelectCardIndex(index)}
              type="button"
            >
              {item.cardId}
            </button>
          ))}
        </nav>
      ) : null}
      {children}
    </section>
  ),
}));

vi.mock('renderer/features/interview/ui', () => ({
  QuestionArea: ({ audioEvidence }: { audioEvidence?: ReactNode }) => (
    <section data-shared-question>{audioEvidence}</section>
  ),
  AnswerArea: () => <section data-shared-reference />,
}));

vi.mock(
  'renderer/features/interview/ui/replayReview/CandidateAnswerEditor',
  () => ({
    CandidateAnswerEditor: ({
      audioEvidence,
      readOnly,
      value,
    }: {
      audioEvidence?: ReactNode;
      readOnly?: boolean;
      value?: string;
    }) => (
      <section data-answer-readonly={readOnly ? 'true' : 'false'}>
        <span>{value}</span>
        {audioEvidence}
      </section>
    ),
  })
);

vi.mock(
  'renderer/features/interview/ui/replayReview/CardAudioBindingsSummary',
  () => ({
    CardAudioBindingsSummary: ({
      onCancelTranscription,
      slot,
    }: {
      onCancelTranscription: () => void;
      slot: string;
    }) => (
      <button
        data-production-audio={slot}
        onClick={onCancelTranscription}
        type="button"
      >
        production audio
      </button>
    ),
  })
);

vi.mock(
  'renderer/features/interview/ui/replayReview/ReplayReviewPanel',
  () => ({
    ReplayReviewPanel: ({
      cardReview,
    }: {
      cardReview?: { status?: string };
    }) => (
      <section data-production-card-review={cardReview?.status ?? 'none'} />
    ),
  })
);

type IntendedPracticeCardProps = ComponentProps<typeof PracticeCard>;

const PracticeCardUnderTest = PracticeCard;

const roots: ReturnType<typeof createRoot>[] = [];

const buildAttemptModel = (
  /** 当前参考答案是否已经揭晓。 */ revealed: boolean
): PracticeCardDisplayModel =>
  ({
    ...practiceCardContinuousReadyFixture,
    referenceVisibility: revealed ? 'revealed' : 'hidden',
    reviewPreference: { generateAiReview: true },
    attemptHistory: {
      selectedAttemptId: revealed ? 'attempt-history-1' : 'attempt-current',
      items: [
        {
          id: 'attempt-current',
          label: '本次回答',
          status: 'idle',
          isCurrent: true,
          answerText: '这是本次尚未保存的回答。',
          audioBindings: {
            questionSource: [],
            candidateAnswerSource: [],
          },
          review: { status: 'generating' },
          contentVersionLabel: '参考答案版本 3',
          detailRows: ['练习来源：当前计划'],
        },
        {
          id: 'attempt-history-1',
          label: '第 4 次 · 7 月 20 日',
          status: 'done',
          isCurrent: false,
          answerText: '这是历史回答，必须只读展示。',
          audioBindings: {
            questionSource: [],
            candidateAnswerSource: [],
          },
          review: { status: 'ready' },
          contentVersionLabel: '参考答案版本 2',
          detailRows: ['自评：掌握', '练习用时：2 分 14 秒'],
        },
      ],
    },
    card: {
      ...practiceCardContinuousReadyFixture.card,
      audioBindings: {
        questionSource: [],
        candidateAnswerSource: [],
      },
    },
  }) as PracticeCardDisplayModel;

const renderCard = (
  /** 当前 Story 等价的生产展示模型。 */ model: PracticeCardDisplayModel,
  /** 覆盖需要断言的页面动作。 */ overrides: Partial<
    IntendedPracticeCardProps
  > = {}
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const props: IntendedPracticeCardProps = {
    model,
    onAnswerChange: vi.fn(),
    onAudioAction: vi.fn(),
    onRetrySpeechAvailability: vi.fn(),
    onRetryAttemptReview: vi.fn(),
    onRevealReference: vi.fn(),
    onSelectAttempt: vi.fn(),
    onSelectDevice: vi.fn(),
    onSelectRating: vi.fn(),
    onSetGenerateAiReview: vi.fn(),
    onSubmitAndAdvance: vi.fn(),
    onSubmitBufferedAudio: vi.fn(),
    onToggleCapture: vi.fn(),
    ...overrides,
  };
  act(() => root.render(<PracticeCardUnderTest {...props} />));
  return { container, props };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('PracticeCard attempt lifecycle', () => {
  it('未揭晓时隐藏 Docker 并默认勾选同时生成 AI 复盘', () => {
    const { container } = renderCard(buildAttemptModel(false));

    expect(
      container.querySelector('[data-practice-card]')?.getAttribute('class')
    ).toContain('h-auto');
    expect(container.querySelector('[data-practice-dock]')).toBeNull();
    expect(
      container.querySelector<HTMLInputElement>(
        '[data-generate-practice-review]'
      )?.checked
    ).toBe(true);
  });

  it('揭晓时立即传递默认 AI 复盘选择', () => {
    const onRevealReference = vi.fn();
    const { container } = renderCard(buildAttemptModel(false), {
      onRevealReference,
    });

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-reveal-practice-reference]')
        ?.click()
    );

    expect(onRevealReference).toHaveBeenCalledWith({
      generateAiReview: true,
    });
  });

  it('揭晓后的历次回答卡片使用成长页面外层滚动', () => {
    const { container } = renderCard(buildAttemptModel(true));

    expect(
      container
        .querySelector('[data-shared-card-viewport]')
        ?.getAttribute('data-content-scroll-mode')
    ).toBe('page');
  });

  it('揭晓前的答题页面使用页面滚动', () => {
    const { container } = renderCard(buildAttemptModel(false));

    expect(
      container
        .querySelector('[data-shared-card-viewport]')
        ?.getAttribute('data-content-scroll-mode')
    ).toBe('page');
  });

  it('揭晓前允许用户取消本次 AI 复盘', () => {
    const onSetGenerateAiReview = vi.fn();
    const { container } = renderCard(buildAttemptModel(false), {
      onSetGenerateAiReview,
    });

    act(() =>
      container
        .querySelector<HTMLInputElement>('[data-generate-practice-review]')
        ?.click()
    );

    expect(onSetGenerateAiReview).toHaveBeenCalledWith(false);
  });

  it('问题与回答音频直接复用生产动作组件', () => {
    const onAudioAction = vi.fn();
    const { container } = renderCard(buildAttemptModel(false), {
      onAudioAction,
    });

    expect(
      container.querySelector('[data-production-audio="questionSource"]')
    ).not.toBeNull();
    expect(
      container.querySelector(
        '[data-production-audio="candidateAnswerSource"]'
      )
    ).not.toBeNull();
    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-production-audio="candidateAnswerSource"]'
        )
        ?.click()
    );
    expect(onAudioAction).toHaveBeenCalledWith({
      type: 'CANCEL_BOUND_AUDIO_TRANSCRIPTION',
      owner: {
        kind: 'practice-attempt',
        attemptId: 'attempt-current',
        cardId: 'card-cache-consistency',
      },
    });
  });

  it('揭晓后 Docker 只切换历次回答并联动只读回答与复盘', () => {
    const { container } = renderCard(buildAttemptModel(true));

    expect(
      container.querySelector('[data-practice-card]')?.getAttribute('class')
    ).toContain('h-auto');
    expect(
      container.querySelector('[data-practice-dock="历次回答"]')
    ).not.toBeNull();
    expect(
      container
        .querySelector('[data-practice-dock]')
        ?.getAttribute('data-practice-dock-position')
    ).toBe('历史回答 {current}/{total}');
    expect(container.textContent).toContain('attempt-history-1');
    expect(container.textContent).toContain('这是历史回答，必须只读展示。');
    expect(
      container.querySelector('[data-answer-readonly="true"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-production-card-review="ready"]')
    ).not.toBeNull();
  });

  it('Docker 从 Q1 开始编号且揭晓后的本次回答仍可编辑', () => {
    const currentSelected = buildAttemptModel(true);
    currentSelected.attemptHistory.selectedAttemptId = 'attempt-current';
    const { container } = renderCard(currentSelected);

    expect(
      Array.from(
        container.querySelectorAll<HTMLElement>('[data-attempt-number]')
      ).map(item => item.dataset.attemptNumber)
    ).toEqual(['1', '2']);
    expect(
      container.querySelector('[data-answer-readonly="false"]')
    ).not.toBeNull();
  });

  it('Docker 点击回答记录时只提交目标 Attempt 标识', () => {
    const onSelectAttempt = vi.fn();
    const { container } = renderCard(buildAttemptModel(true), {
      onSelectAttempt,
    });

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-select-attempt="attempt-current"]'
        )
        ?.click()
    );

    expect(onSelectAttempt).toHaveBeenCalledWith('attempt-current');
  });
});
