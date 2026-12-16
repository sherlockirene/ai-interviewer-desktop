// 专注复习必须实际组合现有 QA 卡片组件，而不是另做相似页面。
// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PracticeCardDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { practiceCardRevealedFixture } from '../__storybooks__/practiceCardReadyFixtures';
import { PracticeCard } from '../PracticeCard';

vi.mock('renderer/features/interview/ui/interviewOverlay/CardViewport', () => ({
  CardViewport: ({
    children,
    surfaceVariant,
  }: {
    children: ReactNode;
    surfaceVariant?: string;
  }) => (
    <section
      data-shared-card-viewport
      data-surface-variant={surfaceVariant ?? 'default'}
    >
      {children}
    </section>
  ),
}));

vi.mock('renderer/features/interview/ui', () => ({
  QuestionArea: ({
    audioEvidence,
    surfaceVariant,
  }: {
    audioEvidence?: ReactNode;
    surfaceVariant?: string;
  }) => (
    <section
      data-shared-question-area
      data-surface-variant={surfaceVariant}
    >
      {audioEvidence}
    </section>
  ),
  AnswerArea: ({ surfaceVariant }: { surfaceVariant?: string }) => (
    <section
      data-shared-answer-area
      data-surface-variant={surfaceVariant}
    />
  ),
}));

vi.mock(
  'renderer/features/interview/ui/replayReview/CandidateAnswerEditor',
  () => ({
    CandidateAnswerEditor: ({
      audioEvidence,
    }: {
      audioEvidence?: ReactNode;
    }) => <section data-shared-answer-editor>{audioEvidence}</section>,
  })
);

vi.mock(
  'renderer/features/interview/ui/replayReview/ReplayReviewPanel',
  () => ({ ReplayReviewPanel: () => <section data-shared-review-panel /> })
);

const roots: ReturnType<typeof createRoot>[] = [];

const renderCard = (model: PracticeCardDisplayModel) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <PracticeCard
        model={model}
        onAnswerChange={vi.fn()}
        onAudioAction={vi.fn()}
        onRetrySpeechAvailability={vi.fn()}
        onRetryAttemptReview={vi.fn()}
        onRevealReference={vi.fn()}
        onSelectAttempt={vi.fn()}
        onSelectDevice={vi.fn()}
        onSelectRating={vi.fn()}
        onSetGenerateAiReview={vi.fn()}
        onSubmitAndAdvance={vi.fn()}
        onSubmitBufferedAudio={vi.fn()}
        onToggleCapture={vi.fn()}
      />
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('PracticeCard shared QA composition', () => {
  it('使用共享卡片视口、问题区、回答编辑器和结构化答案区', () => {
    const container = renderCard(practiceCardRevealedFixture);

    expect(container.querySelector('[data-shared-card-viewport]')).not.toBeNull();
    expect(container.querySelector('[data-shared-question-area]')).not.toBeNull();
    expect(container.querySelector('[data-shared-answer-editor]')).not.toBeNull();
    expect(container.querySelector('[data-shared-answer-area]')).not.toBeNull();
    expect(
      container.querySelector('[data-shared-question-area]')?.getAttribute(
        'data-surface-variant'
      )
    ).toBe('qa-card');
    expect(
      container.querySelector('[data-shared-answer-area]')?.getAttribute(
        'data-surface-variant'
      )
    ).toBe('qa-card');
    expect(
      container.querySelector(
        '[data-testid="card-audio-bindings-summary-questionSource"]'
      )
    ).not.toBeNull();
    expect(
      container.querySelector(
        '[data-testid="card-audio-bindings-summary-candidateAnswerSource"]'
      )
    ).not.toBeNull();
    expect(
      container
        .querySelector('[data-shared-review-panel]')
        ?.closest('[data-card-review-card]')
    ).not.toBeNull();
  });
});
