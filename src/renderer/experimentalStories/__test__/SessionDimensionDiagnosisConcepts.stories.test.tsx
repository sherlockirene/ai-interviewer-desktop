// @vitest-environment jsdom
// 中文：维度诊断实验复用真实整轮复盘统计，验证紧凑图表卡的数据与信息层级。
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import * as diagnosisStories from '../SessionDimensionDiagnosisConcepts.stories';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('SessionDimensionDiagnosisConcepts story', () => {
  it('用三个容量环展示当前指标，并将稳定范围摘要放在图表上方', () => {
    expect(diagnosisStories.default.title).toBe(
      'Experimental/Session Review/Current Dimension Diagnosis'
    );

    const StoryComponent = diagnosisStories.default.component;
    if (!StoryComponent) {
      throw new Error('Session dimension diagnosis story component is required');
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <StoryComponent
          activeDimensionId="reliability"
          review={candidateSessionReviewReadyFixture}
        />
      )
    );

    const report = candidateSessionReviewReadyFixture.report;
    const distribution = report.statistics.dimensionDistributions.reliability;
    const leverage = report.statistics.improvementLeverage.find(
      item => item.dimensionId === 'reliability'
    );
    const insight = report.narrative.dimensionInsights.reliability;
    if (!insight || !leverage) {
      throw new Error('Reliability fixture data is required');
    }

    const card = container.querySelector('[data-diagnosis-card]');
    expect(card).toBeTruthy();
    expect(container.querySelectorAll('[data-diagnosis-card]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-diagnosis-chart]')).toHaveLength(3);
    expect(container.querySelector('[data-diagnosis-equal-columns]')).toBeTruthy();
    expect(container.querySelector('[data-diagnosis-layout-option]')).toBeNull();
    expect(
      card?.querySelector('[data-diagnosis-chart] h3')?.textContent
    ).toBe('关键指标');
    expect(
      Array.from(
        card?.querySelectorAll(
          '.session-dimension-diagnosis__capacity-metric > span'
        ) ?? []
      ).map(label => label.textContent)
    ).toEqual(['当前得分', '权重', '理论机会']);

    const scoreRing = card?.querySelector('[data-diagnosis-score-ring]');
    expect(card?.querySelectorAll('[data-diagnosis-capacity-ring]')).toHaveLength(3);
    expect(scoreRing?.getAttribute('aria-label')).toContain(String(leverage.score));
    const capacityRings = Array.from(
      card?.querySelectorAll('[data-diagnosis-capacity-ring]') ?? []
    );
    expect(
      capacityRings.map(ring =>
        ring.querySelector('.session-dimension-diagnosis__ring-value')?.getAttribute('stroke')
      )
    ).toEqual([
      'var(--chart-2)',
      'var(--chart-1)',
      'var(--chart-3)',
    ]);
    expect(
      capacityRings.every(ring => ring.getAttribute('data-diagnosis-ring-size') === 'large')
    ).toBe(true);
    expect(
      capacityRings.every(
        ring => ring.querySelector('.session-dimension-diagnosis__ring')?.getAttribute('viewBox') === '0 0 100 100'
      )
    ).toBe(true);
    expect(
      capacityRings.every(
        ring => ring.querySelector('.session-dimension-diagnosis__ring-center strong')
      )
    ).toBe(true);
    expect(card?.querySelector('[data-diagnosis-score]')?.textContent).toBe(
      String(leverage.score)
    );
    expect(card?.querySelector('[data-diagnosis-weight]')?.textContent).toBe(
      `${leverage.weight}%`
    );
    const weightRing = card?.querySelector('[data-diagnosis-weight-chart]');
    expect(weightRing?.getAttribute('aria-label')).toContain(
      `权重 ${leverage.weight}% / 总权重 100%`
    );
    expect(weightRing?.hasAttribute('data-diagnosis-capacity-ring')).toBeTruthy();
    expect(
      weightRing?.querySelector('[data-diagnosis-ring-fraction]')?.getAttribute(
        'data-diagnosis-ring-fraction'
      )
    ).toBe(String(leverage.weight / 100));
    expect(
      card?.querySelector('[data-diagnosis-opportunity]')?.textContent?.trim()
    ).toBe(leverage.opportunity.toFixed(1));
    const opportunityRing = card?.querySelector(
      '[data-diagnosis-opportunity-chart]'
    );
    expect(opportunityRing?.getAttribute('aria-label')).toContain(
      `理论机会 ${leverage.opportunity.toFixed(1)} / ${leverage.weight} 分`
    );
    expect(
      opportunityRing?.hasAttribute('data-diagnosis-capacity-ring')
    ).toBeTruthy();
    expect(
      opportunityRing
        ?.querySelector('[data-diagnosis-ring-fraction]')
        ?.getAttribute('data-diagnosis-ring-fraction')
    ).toBe(String(leverage.opportunity / leverage.weight));
    expect(card?.querySelectorAll('[data-diagnosis-sample-count]')).toHaveLength(1);
    expect(card?.querySelector('[data-diagnosis-volatility]')?.textContent).toContain(
      String(distribution.volatility)
    );

    const rangeChart = card?.querySelector('[data-diagnosis-range-plot]');
    expect(rangeChart?.getAttribute('aria-label')).toContain(
      `最小 ${distribution.minimum}`
    );
    expect(rangeChart?.getAttribute('aria-label')).toContain(
      `最大 ${distribution.maximum}`
    );
    expect(
      Array.from(
        rangeChart?.querySelectorAll('[data-diagnosis-range-tick]') ?? []
      ).map(tick => tick.getAttribute('data-diagnosis-range-tick'))
    ).toEqual(distribution.minimum >= 50 ? ['50', '75', '100'] : ['0', '50', '100']);
    expect(card?.querySelector('[data-diagnosis-boxplot]')).toBeTruthy();
    expect(card?.querySelector('[data-diagnosis-iqr-band]')).toBeTruthy();
    expect(card?.querySelector('[data-diagnosis-mean-marker]')).toBeTruthy();
    expect(card?.querySelector('[data-diagnosis-range-whisker]')).toBeTruthy();
    const includedCards = report.cards
      .filter(item => item.included && typeof item.dimensions?.reliability === 'number')
      .sort((left, right) => left.order - right.order);
    const samplePoints = Array.from(
      card?.querySelectorAll('[data-diagnosis-sample-score]') ?? []
    );
    expect(samplePoints).toHaveLength(distribution.sampleCount);
    expect(
      samplePoints.map(point => [
        point.getAttribute('data-card-id'),
        point.getAttribute('data-diagnosis-sample-order'),
        point.getAttribute('data-diagnosis-sample-score'),
      ])
    ).toEqual(
      includedCards.map(item => [
        item.cardId,
        String(item.order),
        String(item.dimensions?.reliability),
      ])
    );
    expect(
      samplePoints.map(point => point.querySelector('title')?.textContent)
    ).toEqual(
      includedCards.map(item => `${item.questionTitle} · ${item.dimensions?.reliability} 分`)
    );
    expect(card?.querySelector('[data-diagnosis-sources]')).toBeNull();
    const rangeCaption = card?.querySelector('[data-diagnosis-range-caption]');
    expect(rangeCaption?.textContent).toContain(
      `P25–P75 ${distribution.lowerQuartile.toFixed(1)}–${distribution.upperQuartile.toFixed(1)}`
    );
    expect(rangeCaption?.textContent).toContain(
      `均值 ${distribution.average}`
    );
    expect(
      rangeCaption &&
        rangeChart &&
        Boolean(
          rangeCaption.compareDocumentPosition(rangeChart) &
            Node.DOCUMENT_POSITION_FOLLOWING
        )
    ).toBeTruthy();

    const stageBars = Array.from(
      card?.querySelectorAll('[data-diagnosis-stage-bar]') ?? []
    );
    expect(stageBars.map(bar => bar.getAttribute('data-diagnosis-stage-value'))).toEqual([
      String(distribution.firstHalfAverage),
      String(distribution.secondHalfAverage),
    ]);
    expect(card?.querySelector('[data-diagnosis-stage-connector]')).toBeNull();
    expect(card?.querySelector('[data-diagnosis-stage-change]')?.textContent).toContain(
      `+${distribution.change}`
    );

    expect(card?.querySelector('[data-diagnosis-ai-summary]')?.textContent).toContain(
      insight.summary
    );
    expect(card?.querySelector('[data-diagnosis-ai-action]')?.textContent).toContain(
      insight.nextAction
    );
    expect(card?.querySelectorAll('[data-diagnosis-ai-label]')).toHaveLength(2);
  });
});
