// 卡片成长只扩展聚合概览，Practice 揭晓态及其异常职责保持不变。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardGrowthDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { practiceCardReviewReadyFixture } from '../../practice/__storybooks__/practiceCardReadyFixtures';
import { CardGrowthDetail } from '../CardGrowthDetail';

vi.mock(
  '../CardGrowthTrendChart',
  () => ({
    CardGrowthTrendChart: ({
      baselineScore,
      items,
    }: {
      baselineScore?: number;
      items: Array<{
        attemptId: string;
        label: string;
        score?: number;
        selfRating?: string;
      }>;
    }) => (
      <div data-growth-trend data-growth-baseline={baselineScore}>
        {items.map(item => (
          <span data-growth-trend-point={item.attemptId} key={item.attemptId}>
            {item.label}:{item.score}:{item.selfRating}
          </span>
        ))}
      </div>
    ),
  })
);

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({ ariaLabel }: { ariaLabel: string }) => (
    <div aria-label={ariaLabel} data-growth-chart-frame />
  ),
}));

vi.mock(
  'renderer/features/interview/ui/interviewOverlay/CardViewport',
  () => ({
    CardViewport: ({
      activeCardIndex,
      children,
      onSelectCardIndex,
      timelineItems,
    }: {
      activeCardIndex: number;
      children: React.ReactNode;
      onSelectCardIndex: (index: number) => void;
      timelineItems: Array<{ cardId: string }>;
    }) => (
      <div data-card-viewport data-selected-index={activeCardIndex}>
        <div data-practice-dock>
          {timelineItems.map((item, index) => (
            <button
              data-attempt-switch={item.cardId}
              key={item.cardId}
              onClick={() => onSelectCardIndex(index)}
              type="button"
            >
              {item.cardId}
            </button>
          ))}
        </div>
        {children}
      </div>
    ),
  })
);

const sourceAttempts = practiceCardReviewReadyFixture.attemptHistory.items;
const latestAttempt = {
  ...sourceAttempts[0]!,
  id: 'attempt-5',
  isCurrent: false,
  label: '第 5 次 · 7 月 22 日',
  startedAt: Date.parse('2026-07-22T19:42:00+08:00'),
  detailRows: ['自评：掌握', 'AI 总分：82', '练习用时：1 分 42 秒'],
};
const middleAttempt = {
  ...sourceAttempts[1]!,
  id: 'attempt-4',
  startedAt: Date.parse('2026-07-20T19:42:00+08:00'),
  label: '第 4 次 · 7 月 20 日',
  detailRows: ['自评：困难', 'AI 总分：69', '练习用时：2 分 14 秒'],
};
const earliestAttempt = {
  ...sourceAttempts[1]!,
  id: 'attempt-1',
  startedAt: Date.parse('2026-07-12T19:42:00+08:00'),
  label: '第 1 次 · 7 月 12 日',
  answerText: '我会先更新数据库，然后删除缓存。',
  detailRows: ['自评：重来', 'AI 总分：48', '练习用时：3 分 08 秒'],
};

const model: CardGrowthDisplayModel = {
  baselineScore: 48,
  practice: {
    ...practiceCardReviewReadyFixture,
    attemptCount: 5,
    attemptHistory: {
      items: [latestAttempt, middleAttempt, earliestAttempt],
      selectedAttemptId: middleAttempt.id,
    },
  },
  status: 'ready',
  summary: {
    aiCoverageLabel: '3 / 5 次',
    attemptCount: 5,
    latestScoreLabel: '82',
    nextReviewLabel: '明天 09:30',
    nextReviewAtTimestamp: Date.parse('2026-07-23T09:30:00+08:00'),
  },
  trend: [
    {
      attemptId: 'attempt-1',
      label: '首次',
      score: 48,
      selfRating: 'again',
    },
    {
      attemptId: 'attempt-4',
      label: '第 4 次',
      score: 69,
      selfRating: 'hard',
    },
    {
      attemptId: 'attempt-5',
      label: '最近',
      score: 82,
      selfRating: 'good',
    },
  ],
};

const roots: ReturnType<typeof createRoot>[] = [];
const onSelectAttempt = vi.fn();
const onPausePractice = vi.fn();

const renderDetail = (
  displayModel: CardGrowthDisplayModel = model,
  /** 是否渲染 Growth 自带的旧会话栏。 */ showSessionHeader = true,
  interactionMode: 'practice' | 'detail' = 'practice'
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <CardGrowthDetail
        model={displayModel}
        interactionMode={interactionMode}
        onAnswerChange={vi.fn()}
        onAudioAction={vi.fn()}
        onPausePractice={onPausePractice}
        onRetryAttemptReview={vi.fn()}
        onRetrySpeechAvailability={vi.fn()}
        onRevealReference={vi.fn()}
        onSelectDevice={vi.fn()}
        onSelectAttempt={onSelectAttempt}
        onSelectRating={vi.fn()}
        onSetGenerateAiReview={vi.fn()}
        onSubmitAndAdvance={vi.fn()}
        onSubmitBufferedAudio={vi.fn()}
        onToggleCapture={vi.fn()}
        showSessionHeader={showSessionHeader}
      />
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
  onSelectAttempt.mockReset();
  onPausePractice.mockReset();
});

describe('CardGrowthDetail', () => {
  it('嵌入独立专注页时允许隐藏重复会话栏', () => {
    const container = renderDetail(model, false);
    const growthRoot = container.querySelector('[data-card-growth-detail]');

    expect(container.textContent).not.toContain('暂停复习');
    expect(container.querySelector('[data-growth-session-header]')).toBeNull();
    expect(container.querySelector('[data-growth-overview]')).toBeTruthy();
    expect(container.querySelector('[data-practice-card]')).toBeTruthy();
    expect(growthRoot?.className).toContain('max-w-6xl');
  });

  it('Growth 常驻拥有会话栏，揭晓前只展示作为子部件的 Practice', () => {
    const hiddenModel: CardGrowthDisplayModel = {
      ...model,
      practice: { ...model.practice, referenceVisibility: 'hidden' },
    };
    const container = renderDetail(hiddenModel);

    expect(container.querySelector('[data-growth-overview]')).toBeNull();
    expect(container.querySelector('[data-practice-card]')).not.toBeNull();
    const practiceCard = container.querySelector('[data-practice-card]');
    expect(practiceCard?.className).toContain('w-full');
    expect(practiceCard?.className).not.toContain('max-w-5xl');
    expect(practiceCard?.className).not.toContain('mx-auto');
    const pauseButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent?.includes('暂停复习')
    );
    expect(pauseButton).toBeDefined();
    act(() => pauseButton?.click());
    expect(onPausePractice).toHaveBeenCalledOnce();
  });

  it('先展示可解释成长概览和带入池基线与自评对照的成长趋势', () => {
    const container = renderDetail();

    expect(
      container.querySelector('[data-growth-summary-grid]')?.className
    ).toContain('w-full');
    expect(
      container.querySelector('[data-growth-summary-grid]')?.className
    ).toContain('items-stretch');
    expect(
      container.querySelector('[data-growth-score-panel]')?.className
    ).toContain('min-w-0');
    expect(
      container.querySelector('[data-growth-score-panel]')?.className
    ).toContain('w-full');

    expect(container.textContent).toContain('累计练习');
    expect(container.textContent).toContain('5 次');
    expect(container.textContent).toContain('AI 复盘覆盖');
    expect(container.textContent).not.toContain('3 / 5 次');
    expect(container.textContent).toContain('已复盘');
    expect(container.textContent).toContain('待复盘');
    expect(container.textContent).toContain('最近有效分数');
    expect(container.textContent).toContain('82');
    expect(container.textContent).not.toContain('下次复习');
    expect(container.textContent).not.toContain('明天 09:30');
    expect(container.textContent).toContain('练习成长趋势');
    expect(container.textContent).not.toContain('AI 分数成长');
    expect(container.textContent).toContain(
      'AI 分数、自评变化与入池基线使用独立视觉语义，不补造缺失记录。'
    );
    expect(container.textContent).toContain(
      '部分练习尚无有效 AI 分数，趋势仅展示 3 个真实数据点。'
    );
    expect(container.querySelectorAll('[data-growth-trend-point]')).toHaveLength(
      3
    );
    const summaryItems = Array.from(
      container.querySelectorAll<HTMLElement>('[data-growth-summary-item]')
    );
    expect(summaryItems).toHaveLength(3);
    const activityChart = container.querySelector('[data-growth-activity-chart]');
    expect(activityChart?.getAttribute('data-practice-count')).toBe('5');
    expect(activityChart?.getAttribute('data-next-review-at')).toBe(
      String(model.summary.nextReviewAtTimestamp)
    );
    expect(
      container.querySelector('[data-growth-activity-legend]')
    ).toBeNull();
    const coverageChart = container.querySelector('[data-growth-ai-coverage-chart]');
    expect(coverageChart?.getAttribute('data-covered-count')).toBe('3');
    expect(coverageChart?.getAttribute('data-attempt-count')).toBe('5');
    expect(container.querySelector('[data-growth-latest-score-ring]')?.getAttribute('data-value')).toBe('82');
    const latestScoreChart = container.querySelector(
      '[data-growth-latest-score-chart="ring"]'
    );
    expect(latestScoreChart?.className).toContain('flex-1');
    expect(latestScoreChart?.className).toContain('min-h-36');
    expect(latestScoreChart?.className).toContain('items-center');
    expect(container.textContent).toContain('练习节奏');
    expect(summaryItems.every(item => item.className.includes('bg-[var(--ui-surface-raised)]'))).toBe(true);
    expect(summaryItems.every(item => !item.className.includes('border'))).toBe(true);
    expect(summaryItems.every(item => item.className.includes('p-4'))).toBe(true);
    const scorePanel = container.querySelector('[data-growth-score-panel]');
    expect(scorePanel?.className).toContain('bg-[var(--ui-surface-raised)]');
    expect(scorePanel?.className).not.toContain('border');
    expect(
      container
        .querySelector('[data-growth-trend]')
        ?.getAttribute('data-growth-baseline')
    ).toBe('48');
  });

  it('成长概览覆盖率不重复展示同一比例，最近分数使用完整圆环', () => {
    const container = renderDetail();
    const coverageCard = Array.from(
      container.querySelectorAll<HTMLElement>('[data-growth-summary-item]')
    ).find(card => card.textContent?.includes('AI 复盘覆盖'));

    expect(coverageCard?.textContent).not.toContain(model.summary.aiCoverageLabel);
    expect(coverageCard?.textContent).toContain('已复盘');
    expect(coverageCard?.textContent).toContain('待复盘');
    expect(container.querySelector('[data-growth-latest-score-ring]')).toBeTruthy();
  });

  it('揭晓后在练习模式和详情模式都把成长概览放在答题卡之前', () => {
    const practiceContainer = renderDetail(model, false, 'practice');
    const practiceCard = practiceContainer.querySelector('[data-practice-card]');
    const practiceOverview = practiceContainer.querySelector('[data-growth-overview]');

    expect(practiceCard).not.toBeNull();
    expect(practiceOverview).not.toBeNull();
    expect(
      Boolean(
        practiceOverview!.compareDocumentPosition(practiceCard!) &
          Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);

    const detailContainer = renderDetail(model, false, 'detail');
    const detailCard = detailContainer.querySelector('[data-practice-card]');
    const detailOverview = detailContainer.querySelector('[data-growth-overview]');

    expect(detailCard).not.toBeNull();
    expect(detailOverview).not.toBeNull();
    expect(
      Boolean(
        detailOverview!.compareDocumentPosition(detailCard!) &
          Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);
  });

  it('原卡问题和参考答案只展示一次，并复用 Practice Dock 切换单个 Attempt', () => {
    const container = renderDetail();
    const text = container.textContent ?? '';
    const questionCount = text.split(model.practice.card.questionText).length - 1;
    const referenceCount = text.split(model.practice.card.summary ?? '').length - 1;

    expect(questionCount).toBe(1);
    expect(referenceCount).toBe(1);
    expect(container.querySelectorAll('[data-practice-dock]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-attempt-switch]')).toHaveLength(3);
    expect(
      Array.from(container.querySelectorAll('[data-attempt-switch]')).map(
        item => item.getAttribute('data-attempt-switch')
      )
    ).toEqual(['attempt-1', 'attempt-4', 'attempt-5']);
    expect(
      container
        .querySelector('[data-card-viewport]')
        ?.getAttribute('data-selected-index')
    ).toBe('1');
    expect(
      container.querySelectorAll('[data-practice-attempt-review-item]')
    ).toHaveLength(1);
    expect(
      container
        .querySelector('[data-practice-attempt-review-item]')
        ?.getAttribute('data-practice-attempt-review-item')
    ).toBe('attempt-4');

    act(() => {
      (container.querySelector('[data-attempt-switch="attempt-1"]') as HTMLButtonElement).click();
    });
    expect(onSelectAttempt).toHaveBeenCalledWith('attempt-1');
  });

  it('只展示当前选择 Attempt 的回答文字、生产音频、内容版本和对应单卡复盘', () => {
    const container = renderDetail();

    expect(container.textContent).toContain(middleAttempt.answerText);
    expect(container.textContent).not.toContain(latestAttempt.answerText);
    expect(container.textContent).not.toContain(earliestAttempt.answerText);
    expect(
      container.querySelectorAll(
        '[data-testid="card-audio-bindings-summary-candidateAnswerSource"]'
      )
    ).toHaveLength(1);
    expect(
      container.querySelectorAll('[data-practice-attempt-details]')
    ).toHaveLength(1);
    expect(
      container.querySelectorAll('[data-replay-card-review-section]')
    ).toHaveLength(1);
    expect(container.textContent).toContain(middleAttempt.contentVersionLabel);
    expect(container.textContent).not.toContain(latestAttempt.contentVersionLabel);
  });

  it('只有一个有效 AI 分数时保留单点并解释无法形成趋势', () => {
    const singleScoreModel: CardGrowthDisplayModel = {
      ...model,
      summary: {
        ...model.summary,
        aiCoverageLabel: '1 / 5 次',
        latestScoreLabel: '48',
      },
      trend: [{ attemptId: 'attempt-1', label: '首次', score: 48 }],
    };
    const container = renderDetail(singleScoreModel);

    expect(container.querySelectorAll('[data-growth-trend-point]')).toHaveLength(
      1
    );
    expect(container.textContent).toContain(
      '目前只有 1 个有效 AI 分数，暂不足以形成变化趋势。'
    );
    expect(
      container.querySelectorAll('[data-practice-attempt-details]')
    ).toHaveLength(1);
  });

  it('没有有效 AI 分数时仍从计划创建时绘制入池基线', () => {
    const noScoreModel: CardGrowthDisplayModel = {
      ...model,
      summary: {
        ...model.summary,
        aiCoverageLabel: '0 / 5 次',
        latestScoreLabel: undefined,
      },
      trend: [],
    };
    const container = renderDetail(noScoreModel);

    expect(container.querySelector('[data-growth-trend]')).not.toBeNull();
    expect(
      container
        .querySelector('[data-growth-trend]')
        ?.getAttribute('data-growth-baseline')
    ).toBe('48');
    expect(container.querySelectorAll('[data-growth-trend-point]')).toHaveLength(
      1
    );
    expect(container.textContent).toContain('入池');
    expect(container.textContent).toContain(
      '尚无有效 AI 分数。可在下方切换历史回答并补生成 AI 复盘。'
    );
    expect(
      container.querySelectorAll('[data-practice-attempt-details]')
    ).toHaveLength(1);
  });

  it('未排期时在概览原位解释原因', () => {
    const unscheduledModel: CardGrowthDisplayModel = {
      ...model,
      statusMessage: '当前计划已暂停，恢复计划后将重新计算下次复习时间。',
      summary: { ...model.summary, nextReviewLabel: undefined },
    };
    const container = renderDetail(unscheduledModel);

    expect(container.textContent).not.toContain('待排期');
    expect(container.textContent).toContain(unscheduledModel.statusMessage);
    expect(container.querySelector('[data-growth-status-message]')).not.toBeNull();
  });
});
