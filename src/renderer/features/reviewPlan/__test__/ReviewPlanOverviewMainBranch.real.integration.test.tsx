// 真实总览入口交互：使用生产主分支、页面组件和复习动作，不替换子组件。
// @vitest-environment jsdom
import { act, fireEvent, render } from '@testing-library/react';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import { generateDailyReviewQueue } from 'renderer/application/domain/reviewPlan/ReviewQueueService';
import { initializeReplayDatabase } from 'main/interviewReplay/replayDbInit';
import { createReviewPlanStore } from 'main/reviewPlan/ReviewPlanStore';
import {
  TRACE_DAY_END,
  TRACE_DAY_START,
  TRACE_NOW,
  createTraceAttempt,
  createTraceBundle,
  createTraceExamResult,
} from 'renderer/application/domain/reviewPlan/__test__/reviewPlanLifecycleTraceFixture';
import { ReviewPlanOverviewMainBranch } from '../ReviewPlanOverviewMainBranch';
import type { ReviewPlanOverviewMainBranchProps } from '../ReviewPlanOverviewMainBranch';
import type { ReviewPracticeSession } from 'shared/review-plan/types';
import {
  reviewPlanTrainingPathCompletedFixture,
  reviewPlanTrainingPathExamFixture,
  reviewPlanTrainingPathReadyFixture,
} from '../ui/overview/__storybooks__/reviewPlanOverviewStateFixtures';

const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

const createTestBundle = (status: 'active' | 'completed' = 'active') => {
  const bundle = createTraceBundle({
    planId: `overview-entry-${status}`,
    versionId: `overview-entry-${status}-version`,
    cardCount: 5,
    durationDays: 3,
  });
  return {
    ...bundle,
    plan: { ...bundle.plan, status },
  };
};

const createRealFacade = () => {
  const directory = mkdtempSync(join(tmpdir(), 'review-plan-overview-'));
  const db = new Database(join(directory, 'review.sqlite'));
  initializeReplayDatabase(db, logger);
  return {
    directory,
    db,
    facade: createReviewPlanStore({ logger, deps: { db } }),
  };
};

const createQueueItems = (bundle: ReturnType<typeof createTestBundle>) => {
  const snapshot = generateDailyReviewQueue({
    queueDate: '2026-08-20',
    dayStartsAt: TRACE_DAY_START,
    dayEndsAt: TRACE_DAY_END,
    generatedAt: TRACE_NOW,
    bundles: [bundle],
    attempts: [],
    memoryStates: [],
    maximumCards: 20,
    maximumNewCards: 20,
  });
  return snapshot.items.map(item => ({
    id: item.id,
    cardId: item.cardId,
    practiceMode: item.practiceMode ?? 'scheduled',
    reasonCodes: item.reasonCodes,
    recommendation: item.recommendation,
  }));
};

const createPath = (
  bundle: ReturnType<typeof createTestBundle>,
  mode: 'baseline' | 'exam' | 'completed'
) => {
  if (mode === 'baseline') {
    return evaluateReviewPlanTrainingPath({
      bundle,
      attempts: [],
      reviewsByAttemptId: {},
      evaluatedAt: TRACE_NOW,
    });
  }
  const attempts = bundle.cards.map((card, index) =>
    createTraceAttempt({
      cardId: card.cardId,
      completedAt: TRACE_NOW - 10_000 + index,
      rating: 'good',
      planId: bundle.plan.id,
      planVersionId: bundle.version.id,
    })
  );
  const examResult = createTraceExamResult({
    id: `exam-${bundle.plan.id}`,
    completedAt: TRACE_NOW,
    failedCardIds: [],
    cardIds: bundle.cards.map(card => card.cardId),
    planVersionId: bundle.version.id,
  });
  return evaluateReviewPlanTrainingPath({
    bundle,
    attempts,
    reviewsByAttemptId: {},
    examResults: mode === 'completed' ? [examResult] : undefined,
    evaluatedAt: TRACE_NOW,
  });
};

const renderMainBranch = (input: {
  model: typeof reviewPlanTrainingPathReadyFixture;
  bundle: ReturnType<typeof createTestBundle>;
  path: ReturnType<typeof createPath>;
  session?: ReviewPracticeSession;
}) => {
  const { db, directory, facade } = createRealFacade();
  const openPractice = vi.fn();
  const queueItems = createQueueItems(input.bundle);
  const props: ReviewPlanOverviewMainBranchProps = {
    activeGenerationJob: undefined,
    adjustmentInputAvailable: false,
    adjusting: false,
    bundles: [input.bundle],
    completionAvailable: false,
    createGenerationService: () => ({}) as never,
    dismissReminder: vi.fn(),
    facade,
    formalDrafts: [],
    hasResumableAheadSession: false,
    hasResumablePractice: Boolean(input.session),
    load: async () => undefined,
    model: input.model,
    onBumpMutationVersion: vi.fn(),
    onOpenPractice: openPractice,
    onReplaceJob: vi.fn(),
    onSelectPlan: vi.fn(),
    onRetryEvaluation: vi.fn(),
    readyQueueItems: queueItems,
    recoveryActions: undefined,
    regenerationJob: undefined,
    reminder: undefined,
    reminderEstimatedMinutes: 0,
    reminderReadyCardIds: [],
    reinforcementCandidates: [],
    reinforcementSelectionOpen: false,
    onReinforcementSelectionOpenChange: vi.fn(),
    resumableAttempt: undefined,
    resumableSession: input.session,
    resumableSessionCanResume: Boolean(input.session),
    selected: input.bundle,
    selectedAdjustment: undefined,
    selectedPlanIsExecutable: true,
    selectedTrainingPath: input.path,
    setParams: vi.fn(),
    startableCardIds: queueItems.map(item => item.cardId),
    startableQueueItems: queueItems,
    structureReady: true,
    runRecoveryAction: async () => undefined,
  };
  const rendered = render(<ReviewPlanOverviewMainBranch {...props} />);
  return {
    ...rendered,
    openPractice,
    cleanup: () => {
      rendered.unmount();
      db.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
};

describe('ReviewPlanOverviewMainBranch real interaction', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it('真实页面点击开始复习后，主分支发出冻结的正式队列请求', async () => {
    const bundle = createTestBundle();
    const rendered = renderMainBranch({
      model: reviewPlanTrainingPathReadyFixture,
      bundle,
      path: createPath(bundle, 'baseline'),
    });
    cleanups.push(rendered.cleanup);

    await act(async () => {
      fireEvent.click(rendered.container.querySelector('[data-start-plan-review]')!);
    });

    expect(rendered.openPractice).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'start',
        planId: bundle.plan.id,
        practiceMode: 'scheduled',
        orderedCardIds: bundle.cards.map(card => card.cardId),
      })
    );
  });

  it('真实页面点击开始模拟考试后，主分支发出全卡考试请求', async () => {
    const bundle = createTestBundle();
    const rendered = renderMainBranch({
      model: reviewPlanTrainingPathExamFixture,
      bundle,
      path: createPath(bundle, 'exam'),
    });
    cleanups.push(rendered.cleanup);

    await act(async () => {
      fireEvent.click(rendered.container.querySelector('[data-start-plan-review]')!);
    });

    expect(rendered.openPractice).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'exam',
        practiceMode: 'exam',
        examCardIds: bundle.cards.map(card => card.cardId),
      })
    );
  });

  it('真实页面点击继续复习后，主分支恢复持久化会话的当前位置', async () => {
    const bundle = createTestBundle();
    const session: ReviewPracticeSession = {
      sessionId: 'overview-resume-session',
      planId: bundle.plan.id,
      planVersionId: bundle.version.id,
      practiceMode: 'scheduled',
      queueItems: [
        {
          id: 'scheduled:card-2',
          cardId: 'card-2',
          practiceMode: 'scheduled',
        },
      ],
      currentIndex: 0,
      status: 'active',
      startedAt: TRACE_NOW,
      updatedAt: TRACE_NOW,
    };
    const rendered = renderMainBranch({
      model: reviewPlanTrainingPathReadyFixture,
      bundle,
      path: createPath(bundle, 'baseline'),
      session,
    });
    cleanups.push(rendered.cleanup);

    await act(async () => {
      fireEvent.click(
        rendered.container.querySelector('[data-resume-plan-review]')!
      );
    });

    expect(rendered.openPractice).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'resume',
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        practiceMode: 'scheduled',
        orderedCardIds: ['card-2'],
      })
    );
  });

  it('真实页面点击考试通过后的巩固入口后，主分支发出一轮全卡巩固请求', async () => {
    const bundle = createTestBundle('completed');
    const rendered = renderMainBranch({
      model: reviewPlanTrainingPathCompletedFixture,
      bundle,
      path: createPath(bundle, 'completed'),
    });
    cleanups.push(rendered.cleanup);

    await act(async () => {
      fireEvent.click(
        rendered.container.querySelector('[data-start-consolidation-round]')!
      );
    });

    expect(rendered.openPractice).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'start',
        practiceMode: 'consolidation',
      })
    );
    const request = rendered.openPractice.mock.calls[0]?.[0] as {
      orderedCardIds: string[];
    };
    expect(new Set(request.orderedCardIds)).toEqual(
      new Set(bundle.cards.map(card => card.cardId))
    );
  });
});
