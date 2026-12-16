// @vitest-environment jsdom
// E05 Video Story 合同测试：锁定独立清单、状态、fixture 和交互阶段条。
import 'renderer/__test__/useChineseTestLanguage';
import { act, createElement } from 'react';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterEach, describe, it } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { ReviewPlanStages } from 'renderer/features/reviewPlan/ui/overview/ReviewPlanStages';
import type { ReviewPlanStageDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import {
  ReviewTrainingExamBaseline,
  ReviewTrainingExamInteractive,
  REVIEW_TRAINING_EXAM_STAGES,
  REVIEW_TRAINING_EXAM_STATES,
  reviewTrainingExamV1Manifest,
} from '../index';
import {
  getReviewTrainingExamPracticeFixture,
  REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE,
} from '../fixtures/reviewTrainingExamFixtures';
import { REVIEW_TRAINING_EXAM_FIXTURES } from '../fixtures';
import type { ReviewTrainingExamState } from '../reviewTrainingExamStates';

const EXPECTED_STATES = [
  'interview-regret',
  'training-path',
  'today-review',
  'baseline-practice',
  'focused-reinforcement',
  'reinforcement-practice',
  'exam-ready',
  'exam-in-progress',
  'exam-failed',
  'weakness-reinforcement',
  'weakness-practice',
  'exam-ready-retry',
  'exam-in-progress-retry',
  'exam-passed',
  'training-complete',
] as const;

const roots: Root[] = [];

const PRACTICE_STATES = [
  'baseline-practice',
  'reinforcement-practice',
  'exam-in-progress',
  'weakness-practice',
  'exam-in-progress-retry',
] as const;

const EXPECTED_CANDIDATE_DIALOGUE = {
  baseline: {
    text: '好的，我想想。先更新数据库，再删除缓存；如果删除失败，就写入任务表，按幂等键重试。',
    storageRef: 'practice-audio://e05-baseline-candidate',
  },
  reinforcement: {
    text: '好的，我想想。先生成业务幂等键，重试时先查状态，成功结果直接复用。',
    storageRef: 'practice-audio://e05-reinforcement-candidate',
  },
  exam: {
    text: '我先说主路径：先写库，再删缓存；失败就落任务表，按幂等键重试，再用对账指标兜底。',
    storageRef: 'practice-audio://e05-exam-candidate',
  },
  weakness: {
    text: '好的，我想想。删除失败先落任务表，按幂等键重试，最后用对账找遗漏。',
    storageRef: 'practice-audio://e05-weakness-candidate',
  },
} as const;

const renderBaseline = (
  stateId: ReviewTrainingExamState,
  extraProps: Record<string, unknown> = {}
): HTMLElement => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      createElement(ReviewTrainingExamBaseline, {
        stateId,
        ...extraProps,
      } as never)
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('E05 review-training-exam Video Story', () => {
  it('exports independent Baseline, Interactive, manifest, states and fixtures', () => {
    assert.equal(typeof ReviewTrainingExamBaseline, 'function');
    assert.equal(typeof ReviewTrainingExamInteractive, 'function');
    assert.equal(reviewTrainingExamV1Manifest.id, 'review-training-exam.v1');
    assert.deepEqual(REVIEW_TRAINING_EXAM_STATES, EXPECTED_STATES);
    assert.deepEqual(reviewTrainingExamV1Manifest.stateIds, EXPECTED_STATES);
    assert.deepEqual(
      Object.keys(REVIEW_TRAINING_EXAM_FIXTURES),
      EXPECTED_STATES
    );
    assert.notEqual(
      reviewTrainingExamV1Manifest.id,
      'review-plan.workspace.v1'
    );
  });

  it('keeps training path and today review as separate anchors and stages', async () => {
    assert.ok(
      reviewTrainingExamV1Manifest.anchors.includes('training-path')
    );
    assert.ok(reviewTrainingExamV1Manifest.anchors.includes('today-review'));
    assert.notEqual(
      reviewTrainingExamV1Manifest.anchors.indexOf('training-path'),
      reviewTrainingExamV1Manifest.anchors.indexOf('today-review')
    );

    const source = await readFile(
      resolve(
        process.cwd(),
        'src/renderer/videoStories/review-training-exam-v1/ReviewTrainingExamInteractive.tsx'
      ),
      'utf8'
    );
    assert.match(source, /data-review-training-exam-stage/);
    assert.match(source, /REVIEW_TRAINING_EXAM_STAGES/);
    assert.doesNotMatch(source, /REVIEW_PLAN_WORKSPACE_STATES/);
    assert.doesNotMatch(source, /ReviewPlanWorkspaceInteractive/);
    assert.doesNotMatch(source, /review-plan\/workspace-v1/);
  });

  it('keeps the high-level navigation separate from product snapshot states', () => {
    assert.deepEqual(REVIEW_TRAINING_EXAM_STAGES, EXPECTED_STATES.filter(state =>
      ![
        'reinforcement-practice',
        'weakness-practice',
        'exam-ready-retry',
        'exam-in-progress-retry',
      ].includes(state)
    ));
    assert.equal(REVIEW_TRAINING_EXAM_STAGES.includes('reinforcement-practice' as never), false);
    assert.equal(REVIEW_TRAINING_EXAM_STAGES.includes('weakness-practice' as never), false);
    assert.equal(REVIEW_TRAINING_EXAM_STAGES.includes('exam-ready-retry' as never), false);
    assert.equal(REVIEW_TRAINING_EXAM_STAGES.includes('exam-in-progress-retry' as never), false);
  });

  it('does not import E02 Story files or state declarations', async () => {
    const sourceFiles = [
      'ReviewTrainingExamBaseline.tsx',
      'ReviewTrainingExamInteractive.tsx',
      'fixtures/index.ts',
    ];
    for (const file of sourceFiles) {
      const source = await readFile(
        resolve(process.cwd(), 'src/renderer/videoStories/review-training-exam-v1', file),
        'utf8'
      );
      assert.doesNotMatch(source, /review-plan\/workspace-v1/);
      assert.doesNotMatch(source, /REVIEW_PLAN_WORKSPACE_STATES/);
      assert.doesNotMatch(source, /ReviewPlanWorkspaceInteractive/);
    }
  });

  it('renders every state with the anchor required by its camera direction', () => {
    for (const stateId of REVIEW_TRAINING_EXAM_STATES) {
      const fixture = REVIEW_TRAINING_EXAM_FIXTURES[stateId];
      const container = renderBaseline(
        stateId,
        fixture.kind === 'practice' ? { practicePhase: 'rated' } : {}
      );
      assert.ok(container.querySelector('[data-video-story-root]'), stateId);
      if (fixture.kind === 'overview') {
        assert.ok(
          container.querySelector('[data-overview-section="plan-contract"]'),
          stateId
        );
        assert.ok(
          container.querySelector('[data-overview-section="stages"]'),
          stateId
        );
        if (
          fixture.overview?.nextAction.action === 'practice' ||
          fixture.overview?.nextAction.action === 'exam'
        ) {
          assert.ok(container.querySelector('[data-start-plan-review]'), stateId);
        }
        if (stateId === 'exam-failed') {
          assert.ok(container.querySelector('[data-review-plan-exam-result]'));
        }
      } else {
        assert.ok(container.querySelector('[data-practice-card]'), stateId);
        assert.ok(container.querySelector('[data-submit-practice]'), stateId);
      }
    }
  });

  it('pins E05 overview and practice Stories to the dark blue product theme', () => {
    for (const stateId of ['training-path', 'baseline-practice'] as const) {
      const container = renderBaseline(stateId);
      assert.ok(
        container.querySelector(
          '[data-ui-theme][data-theme-mode="dark"][data-theme-accent="blue"]'
        ),
        stateId
      );
    }
  });

  it('uses the production question-first practice layout before and after reveal', async () => {
    const unrevealed = renderBaseline('baseline-practice', {
      practicePhase: 'draft',
    });
    assert.equal(
      unrevealed
        .querySelector('[data-review-practice-page]')
        ?.getAttribute('data-review-practice-layout'),
      'question-first'
    );

    const revealed = renderBaseline('baseline-practice', {
      practicePhase: 'revealed',
    });
    assert.equal(
      revealed
        .querySelector('[data-review-practice-page]')
        ?.getAttribute('data-review-practice-layout'),
      'question-first'
    );
    assert.ok(revealed.querySelector('[data-practice-attempt-details]'));

    const storySource = await readFile(
      resolve(
        process.cwd(),
        'src/renderer/videoStories/review-training-exam-v1/ReviewTrainingExamBaseline.tsx'
      ),
      'utf8'
    );
    const productionSource = await readFile(
      resolve(process.cwd(), 'src/renderer/pages/ReviewPracticePage.container.tsx'),
      'utf8'
    );
    assert.match(storySource, /ReviewPracticeQuestionFirst\.css/);
    assert.match(productionSource, /ReviewPracticeQuestionFirst\.css/);
  });

  it('keeps the interactive E05 practice Story on the same theme and layout', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(createElement(ReviewTrainingExamInteractive)));

    const practiceStage = container.querySelector<HTMLButtonElement>(
      '[data-review-training-exam-stage="baseline-practice"]'
    );
    assert.ok(practiceStage);
    act(() => practiceStage.click());

    assert.ok(
      container.querySelector(
        '[data-ui-theme][data-theme-mode="dark"][data-theme-accent="blue"]'
      )
    );
    assert.equal(
      container
        .querySelector('[data-review-practice-page]')
        ?.getAttribute('data-review-practice-layout'),
      'question-first'
    );

    const reveal = container.querySelector<HTMLButtonElement>(
      '[data-reveal-practice-reference]'
    );
    assert.ok(reveal);
    act(() => reveal.click());
    assert.ok(container.querySelector('[data-practice-attempt-details]'));
    assert.equal(
      container
        .querySelector('[data-review-practice-page]')
        ?.getAttribute('data-review-practice-layout'),
      'question-first'
    );
  });

  it('renders all three real training-path stage cards and today schedule anchors', () => {
    const container = renderBaseline('training-path');
    assert.deepEqual(
      Array.from(container.querySelectorAll('[data-review-plan-stage]')).map(
        stage => stage.getAttribute('data-review-plan-stage')
      ),
      [
        'e05-training-stage-1',
        'e05-training-stage-2',
        'e05-training-stage-3',
      ]
    );
    assert.ok(container.querySelector('[data-overview-section="stages"]'));
    assert.ok(
      container.querySelector('[data-overview-section="today-schedule"]')
    );
    assert.ok(container.querySelector('[data-start-plan-review]'));
  });

  it('renders a stable current-stage criteria anchor for the reinforcement gate', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    const stages: ReviewPlanStageDisplayModel[] = [
      {
        id: 'e05-training-stage-2',
        order: 2,
        title: '重点强化',
        objective: '补齐薄弱点',
        status: 'active',
        progressLabel: '进行中',
        progressPercent: 50,
        criteriaLabels: ['完成强化卡片'],
        cardTitles: ['重试机制如何避免重复执行？'],
        criteria: [
          {
            id: 'reinforcement-coverage',
            label: '重点卡覆盖',
            currentLabel: '1 张',
            targetLabel: '2 张',
            progressPercent: 50,
            status: 'pending',
            explanation: '完成重点卡后才能进入模拟考试。',
            kind: 'mastery',
          },
        ],
      },
    ];
    act(() =>
      root.render(createElement(ReviewPlanStages, { stages }))
    );
    assert.ok(container.querySelector('[data-review-plan-stage-criteria]'));
  });

  it('keeps the E05 reinforcement gate visible in its own fixture', () => {
    const container = renderBaseline('focused-reinforcement');
    assert.ok(container.querySelector('[data-review-plan-stage-criteria]'));
    assert.equal(
      container.querySelectorAll('[data-review-plan-criterion]').length,
      3
    );
  });

  it('drives the practice lifecycle from draft to reveal and rating without changing high-level state ids', () => {
    const draft = renderBaseline('baseline-practice', {
      practicePhase: 'draft',
    });
    assert.ok(draft.querySelector('[data-practice-card]'));
    const scrollSentinel = draft.querySelector<HTMLElement>(
      '[data-e05-practice-scroll-sentinel]'
    );
    assert.ok(scrollSentinel?.style.minHeight.includes('100vh'));
    assert.ok(scrollSentinel?.style.minHeight.includes('1px'));
    assert.ok(draft.querySelector('[data-practice-partial-transcript]'));
    assert.ok(draft.querySelector('[data-reveal-practice-reference]'));
    assert.equal(
      draft.querySelector('[data-practice-attempt-details]'),
      null
    );
    assert.equal(draft.querySelector('[data-practice-rating="good"]'), null);
    assert.equal(draft.querySelector('[data-submit-practice]'), null);

    const answered = renderBaseline('baseline-practice', {
      practicePhase: 'answered',
    });
    assert.equal(
      answered.querySelector('[data-practice-partial-transcript]'),
      null
    );
    assert.ok(answered.querySelector('[data-reveal-practice-reference]'));
    assert.ok(
      answered
        .querySelector<HTMLElement>('[data-candidate-answer-input]')
        ?.textContent?.trim()
    );
    assert.equal(
      answered.querySelector('[data-practice-attempt-details]'),
      null
    );
    assert.equal(answered.querySelector('[data-practice-rating="good"]'), null);

    const rated = renderBaseline('baseline-practice', {
      practicePhase: 'rated',
    });
    assert.equal(
      rated.querySelector('[data-reveal-practice-reference]'),
      null
    );
    assert.ok(rated.querySelector('[data-practice-attempt-details]'));
    assert.ok(rated.querySelector('[data-practice-rating="good"]'));
    assert.ok(rated.querySelector('[data-submit-practice]'));
  });

  it('builds each practice queue from distinct cardIndex fixtures', () => {
    const queues = [
      { stateId: 'baseline-practice', sampleCount: 3, total: 12 },
      { stateId: 'reinforcement-practice', sampleCount: 2, total: 4 },
      { stateId: 'exam-in-progress', sampleCount: 3, total: 12 },
      { stateId: 'weakness-practice', sampleCount: 2, total: 3 },
    ] as const;

    for (const { stateId, sampleCount, total } of queues) {
      const cards = Array.from({ length: sampleCount }, (_, cardIndex) =>
        getReviewTrainingExamPracticeFixture(
          stateId,
          'rated',
          1,
          cardIndex
        )
      );

      assert.deepEqual(
        cards.map(card => card?.practice.queueProgress),
        Array.from({ length: sampleCount }, (_, cardIndex) => ({
          current: cardIndex + 1,
          total,
          remainingMinutes: Math.max(2, total * 2 - (cardIndex + 1) * 2),
        }))
      );
      assert.equal(
        new Set(cards.map(card => card?.practice.card.questionText)).size,
        sampleCount,
        stateId
      );
      assert.equal(
        new Set(
          cards.map(card => card?.practice.attemptHistory.items[0]?.answerText)
        ).size,
        sampleCount,
        stateId
      );
      assert.equal(
        new Set(
          cards.map(card =>
            card?.practice.attemptHistory.items[0]?.review?.scoreProfile
              ?.totalScore
          )
        ).size,
        sampleCount,
        stateId
      );
    }
  });

  it('keeps saving within the current practice session until its last card', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => root.render(createElement(ReviewTrainingExamInteractive)));

    const click = (selector: string) => {
      const button = container.querySelector<HTMLButtonElement>(selector);
      assert.ok(button, selector);
      act(() => button.click());
    };

    click('[data-review-training-exam-stage="baseline-practice"]');
    for (const expectedCard of [2, 3]) {
      click('[data-reveal-practice-reference]');
      click('[data-practice-rating="good"]');
      click('[data-submit-practice]');
      assert.ok(container.querySelector('[data-review-practice-page]'));
      assert.equal(
        container.querySelector('[data-review-progress-counter]')?.textContent,
        `${expectedCard} / 12`
      );
    }

    click('[data-reveal-practice-reference]');
    click('[data-practice-rating="good"]');
    click('[data-submit-practice]');
    assert.equal(container.querySelector('[data-review-practice-page]'), null);
    assert.ok(container.querySelector('[data-overview-section="stages"]'));
  });

  it('reveals candidate speech progressively instead of showing a full draft at once', () => {
    const zero = getReviewTrainingExamPracticeFixture(
      'baseline-practice',
      'draft',
      0
    );
    const middle = getReviewTrainingExamPracticeFixture(
      'baseline-practice',
      'draft',
      0.5
    );
    const full = getReviewTrainingExamPracticeFixture(
      'baseline-practice',
      'draft',
      1
    );
    const spokenText = REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE.baseline.spokenText;

    assert.equal(zero?.practice.speech.partialTranscript, undefined);
    assert.equal(
      (middle?.practice.speech.partialTranscript ?? '').length > 0,
      true
    );
    assert.equal(
      middle?.practice.speech.partialTranscript === spokenText,
      false
    );
    assert.ok(
      (middle?.practice.speech.partialTranscript?.length ?? 0) <
        Math.floor(spokenText.length * 0.5),
      'STT should pause between spoken phrases instead of revealing linearly'
    );
    assert.equal(full?.practice.speech.partialTranscript, spokenText);

    const answered = getReviewTrainingExamPracticeFixture(
      'baseline-practice',
      'answered',
      1
    );
    assert.equal(answered?.practice.speech.partialTranscript, undefined);
    assert.equal(answered?.practice.attemptHistory.items[0]?.answerText, spokenText);
  });

  it('keeps the second and third baseline cards bound to their own answers', () => {
    const expected = [
      ['baselineQ2', 'card-e05-cache-order'],
      ['baselineQ3', 'card-e05-compensation-task'],
    ] as const;

    for (const [cardIndex, [dialogueKey, cardId]] of expected.entries()) {
      const fixture = getReviewTrainingExamPracticeFixture(
        'baseline-practice',
        'answered',
        1,
        cardIndex + 1
      );
      assert.equal(fixture?.practice.card.id, cardId);
      assert.equal(
        fixture?.practice.attemptHistory.items[0]?.answerText,
        REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE[dialogueKey].spokenText
      );
      assert.equal(
        fixture?.practice.attemptHistory.items[0]?.audioBindings
          .candidateAnswerSource[0]?.storageRef,
        REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE[dialogueKey].storageRef
      );
    }
  });

  it('binds every practice answer to its own candidate audio track', () => {
    const stateToScenario = {
      'baseline-practice': 'baseline',
      'reinforcement-practice': 'reinforcement',
      'exam-in-progress': 'exam',
      'weakness-practice': 'weakness',
      'exam-in-progress-retry': 'exam',
    } as const;

    for (const [stateId, scenario] of Object.entries(stateToScenario)) {
      const fixture = getReviewTrainingExamPracticeFixture(
        stateId as keyof typeof stateToScenario,
        'draft',
        0.5
      );
      const binding = fixture?.practice.attemptHistory.items[0]
        ?.audioBindings.candidateAnswerSource[0];
      assert.ok(binding, stateId);
      assert.equal(
        binding?.storageRef,
        REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE[scenario].storageRef,
        stateId
      );
      assert.equal(
        REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE[scenario].audioFile,
        `audio/dialogue/e05-${scenario}-candidate.mp3`
      );
    }
  });

  it('renders the candidate spoken text as a progress-bound STT prefix', () => {
    const spokenText = EXPECTED_CANDIDATE_DIALOGUE.baseline.text;
    const initial = renderBaseline('baseline-practice', {
      practicePhase: 'draft',
      practiceProgress: 0,
    });
    assert.equal(initial.querySelector('[data-practice-partial-transcript]'), null);

    const midpoint = renderBaseline('baseline-practice', {
      practicePhase: 'draft',
      practiceProgress: 0.5,
    });
    const midpointText = midpoint.querySelector(
      '[data-practice-partial-transcript]'
    )?.textContent;
    assert.ok(midpointText);
    assert.ok(spokenText.startsWith(midpointText));
    assert.notEqual(midpointText, spokenText);

    const complete = renderBaseline('baseline-practice', {
      practicePhase: 'draft',
      practiceProgress: 1,
    });
    assert.equal(
      complete.querySelector('[data-practice-partial-transcript]')?.textContent,
      spokenText
    );
  });

  it('shows the complete spoken answer after answering and removes partial STT', () => {
    const answered = renderBaseline('baseline-practice', {
      practicePhase: 'answered',
      progress: 0.5,
    });
    assert.equal(
      answered
        .querySelector<HTMLElement>('[data-candidate-answer-input]')
        ?.textContent,
      EXPECTED_CANDIDATE_DIALOGUE.baseline.text
    );
    assert.equal(
      answered.querySelector('[data-practice-partial-transcript]'),
      null
    );
  });

  it('binds every practice attempt to the single-source candidate audio mapping', () => {
    for (const stateId of PRACTICE_STATES) {
      const fixture = getReviewTrainingExamPracticeFixture(
        stateId,
        'answered',
        1
      );
      const attempt = fixture?.practice.attemptHistory.items.find(
        item => item.isCurrent
      );
      const source = attempt?.audioBindings.candidateAnswerSource[0];
      assert.ok(source, stateId);
      const scenario =
        stateId === 'baseline-practice'
          ? 'baseline'
          : stateId === 'reinforcement-practice'
            ? 'reinforcement'
            : stateId === 'exam-in-progress'
              ? 'exam'
              : stateId === 'exam-in-progress-retry'
                ? 'exam'
                : 'weakness';
      assert.equal(
        source?.storageRef,
        EXPECTED_CANDIDATE_DIALOGUE[scenario].storageRef
      );
      assert.equal(attempt?.answerText, EXPECTED_CANDIDATE_DIALOGUE[scenario].text);
    }
  });

  it('binds one complete candidate segment per state and reuses exam audio on retry', () => {
    // 公开包不包含视频制作工具，直接验证前端提供给播放器的音频绑定。
    for (const stateId of PRACTICE_STATES) {
      const fixture = getReviewTrainingExamPracticeFixture(stateId, 'answered', 1);
      const current = fixture?.practice.attemptHistory.items.filter(item => item.isCurrent);
      assert.equal(current?.length, 1, stateId);
      const segments = current?.[0]?.audioBindings.candidateAnswerSource;
      assert.equal(segments?.length, 1, stateId);
      const segment = segments?.[0];
      assert.ok(segment, stateId);
      assert.equal(segment.audioParty, 'local');
      assert.ok(segment.durationSec > 0);
      assert.equal(segment.effectiveSpeechSec, segment.durationSec);
      if (stateId === 'exam-in-progress-retry' || stateId === 'exam-in-progress') {
        assert.equal(segment.storageRef, EXPECTED_CANDIDATE_DIALOGUE.exam.storageRef);
        assert.equal(segment.durationSec, REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE.exam.durationSec);
      }
    }
  });

  it('keeps the failed result details and exposes real FSRS result fields after passing', () => {
    const failed = renderBaseline('exam-failed');
    assert.ok(failed.querySelector('[data-review-plan-exam-result]'));
    assert.ok(
      failed.querySelector('[data-review-plan-exam-result-details]')
    );

    for (const stateId of ['exam-passed', 'training-complete'] as const) {
      const container = renderBaseline(stateId);
      const result = container.querySelector(
        '[data-overview-section="recent-result"]'
      );
      assert.ok(result, stateId);
      if (stateId === 'training-complete') {
        const futureQueue = container.querySelector(
          '[data-overview-section="today-schedule"] [data-formal-queue-group="later"]'
        );
        assert.ok(futureQueue, 'real future schedule group must be visible');
        assert.ok(
          futureQueue?.querySelector('[data-open-review-card]'),
          'real future schedule group must contain cards'
        );
        assert.ok(
          container.querySelector('[data-overview-section="future-load"]'),
          stateId
        );
        assert.equal(
          container.querySelector('[data-future-review-queue]'),
          null,
          'future-load day forecast must not be labeled as a review queue'
        );
        assert.ok(
          container.querySelector('[data-future-load-chart]'),
          'seven-day load chart must be a distinct focus target'
        );
      }
      assert.match(result?.textContent ?? '', /FSRS 调度阶段/);
      assert.match(result?.textContent ?? '', /下次正式复习/);
      assert.match(result?.textContent ?? '', /明天 09:30/);
    }
  });

  it('uses exactly one MemoryRouter in each E05 Story component', async () => {
    for (const file of [
      'ReviewTrainingExamBaseline.tsx',
      'ReviewTrainingExamInteractive.tsx',
    ]) {
      const source = await readFile(
        resolve(
          process.cwd(),
          'src/renderer/videoStories/review-training-exam-v1',
          file
        ),
        'utf8'
      );
      assert.equal((source.match(/<MemoryRouter/g) ?? []).length, 1, file);
    }
  });

  it('mounts the interactive Story with only the high-level stage bar', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => root.render(createElement(ReviewTrainingExamInteractive)));

    assert.ok(
      container.querySelector('[data-review-training-exam-interactive]')
    );
    assert.equal(
      container.querySelectorAll('[data-review-training-exam-stage]').length,
      REVIEW_TRAINING_EXAM_STAGES.length
    );
  });
});
