// 单卡候选人视图必须在真实改进杠杆图上直接标注维度。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const chart = vi.hoisted(() => ({ leverageProps: {} as Record<string, unknown> }));
vi.mock('renderer/shared/ui/primitives/charts', () => ({
  ImprovementLeverageChart: (props: Record<string, unknown>) => {
    chart.leverageProps = props;
    return <div data-improvement-leverage-chart />;
  },
  ScoreRingChart: () => <div />,
  WeightedContributionChart: () => <div />,
}));
vi.mock('../CandidateCardReviewRadarPanel', () => ({
  CandidateCardReviewRadarPanel: () => <div />,
}));

import { CandidateCardReviewOverview } from '../CandidateCardReviewOverview';
import type { SingleCardOverviewDimension } from '../SingleCardOverviewGrid';

const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
  chart.leverageProps = {};
});

describe('CandidateCardReviewOverview', () => {
  it('在实际候选人单卡复盘的改进杠杆图上直接标注维度', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    roots.push(root);

    const dimensions: SingleCardOverviewDimension[] = [
      { id: 'relevance', label: '切题度', score: 79, weight: 15 },
      { id: 'reliability', label: '可靠性', score: 76, weight: 30 },
      { id: 'coverage', label: '完整度', score: 70, weight: 20 },
      { id: 'substantiation', label: '说服力', score: 68, weight: 20 },
      { id: 'clarity', label: '清晰度', score: 83, weight: 15 },
    ];

    act(() =>
      root.render(
        <CandidateCardReviewOverview
          activeDimensionId="reliability"
          activeGuidance={{ text: '验证与风险条件还不够稳定。' }}
          dimensions={dimensions}
          onDimensionSelect={vi.fn()}
          totalScore={75}
        />
      )
    );

    expect(chart.leverageProps).toMatchObject({ presentation: 'labeled' });
  });
});
