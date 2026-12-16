// @vitest-environment jsdom
// 中文：微图只映射整轮复盘的确定性聚合数据，不产生新评分。
import 'renderer/__test__/useChineseTestLanguage';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { CANDIDATE_SESSION_DIMENSION_LABELS } from 'renderer/features/interview/ui/reviewInsights/CandidateSessionReviewPresentation';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import { SessionReviewAggregateMicrocharts } from '../SessionReviewAggregateMicrocharts';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('SessionReviewAggregateMicrocharts', () => {
  it('用点差、分布区间、变化柱和收益柱展示四类聚合数据', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <SessionReviewAggregateMicrocharts
          review={candidateSessionReviewReadyFixture}
        />
      )
    );

    const { aggregate, statistics } = candidateSessionReviewReadyFixture.report;
    const strongestScore =
      aggregate.dimensionAverages[statistics.strongestDimensionId];
    const weakestScore =
      aggregate.dimensionAverages[statistics.weakestDimensionId];
    const strength = container.querySelector(
      '[data-session-insight-chart-card="strength-gap"]'
    );
    expect(strength?.getAttribute('data-strongest-score')).toBe(
      String(strongestScore)
    );
    expect(strength?.getAttribute('data-weakest-score')).toBe(
      String(weakestScore)
    );
    expect(strength?.getAttribute('data-gap')).toBe(
      String(strongestScore - weakestScore)
    );
    const gapItems = Array.from(
      container.querySelectorAll<HTMLElement>('[data-insight-gap-item]')
    );
    expect(gapItems).toHaveLength(2);
    expect(gapItems.map(item => item.dataset.score)).toEqual([
      String(strongestScore),
      String(weakestScore),
    ]);
    expect(
      gapItems.map(item =>
        item.querySelector('[data-insight-gap-value]')?.textContent
      )
    ).toEqual([String(strongestScore), String(weakestScore)]);
    expect(
      gapItems.map(item =>
        item.querySelector<HTMLElement>('[data-insight-gap-bar]')?.style.height
      )
    ).toEqual([`${strongestScore}%`, `${weakestScore}%`]);
    expect(
      gapItems.map(item =>
        item.querySelector('[data-insight-gap-label]')?.textContent
      )
    ).toEqual([
      CANDIDATE_SESSION_DIMENSION_LABELS[statistics.strongestDimensionId],
      CANDIDATE_SESSION_DIMENSION_LABELS[statistics.weakestDimensionId],
    ]);

    const volatilityRows = Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-session-insight-volatility-row]'
      )
    );
    expect(volatilityRows).toHaveLength(5);
    for (const row of volatilityRows) {
      const id = row.dataset.dimensionId as keyof typeof statistics.dimensionDistributions;
      const distribution = statistics.dimensionDistributions[id];
      expect(row.dataset.lower).toBe(String(distribution.lowerQuartile));
      expect(row.dataset.average).toBe(String(distribution.average));
      expect(row.dataset.upper).toBe(String(distribution.upperQuartile));
      expect(row.dataset.volatility).toBe(String(distribution.volatility));
    }

    const momentumRows = Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-session-insight-momentum-row]'
      )
    );
    expect(momentumRows).toHaveLength(5);
    for (const row of momentumRows) {
      const id = row.dataset.dimensionId as keyof typeof statistics.dimensionDistributions;
      const distribution = statistics.dimensionDistributions[id];
      expect(row.dataset.before).toBe(String(distribution.firstHalfAverage));
      expect(row.dataset.after).toBe(String(distribution.secondHalfAverage));
      expect(row.dataset.change).toBe(String(distribution.change));
      expect(row.querySelector('[data-insight-momentum-bar]')).toBeTruthy();
    }
    expect(
      container.querySelector('[data-session-insight-chart="momentum"]')
        ?.querySelectorAll(
          '[data-insight-momentum-range], [data-insight-momentum-point]'
        )
    ).toHaveLength(0);

    const leverageRows = Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-session-insight-leverage-row]'
      )
    );
    expect(leverageRows).toHaveLength(5);
    expect(leverageRows.map(row => row.dataset.dimensionId)).toEqual(
      statistics.improvementLeverage.map(item => item.dimensionId)
    );
    for (const [index, row] of leverageRows.entries()) {
      expect(row.dataset.opportunity).toBe(
        String(statistics.improvementLeverage[index]?.opportunity)
      );
      expect(row.querySelector('[data-insight-leverage-bar]')).toBeTruthy();
    }
  });

  it('使用可访问图表名称，保留样本不足时的分布边界提示', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <SessionReviewAggregateMicrocharts
          review={candidateSessionReviewReadyFixture}
        />
      )
    );

    expect(
      container.querySelectorAll('[data-session-insight-chart][role="img"]')
    ).toHaveLength(4);
    expect(
      container.querySelector('[data-session-insight-chart="stability"]')
        ?.getAttribute('aria-label')
    ).toContain('波动');
  });

  it('四张摘要图在各自卡片右侧成组展示，不再在卡片底部留下空白', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <SessionReviewAggregateMicrocharts
          review={candidateSessionReviewReadyFixture}
        />
      )
    );

    const cards = Array.from(
      container.querySelectorAll('[data-session-insight-chart-card]')
    );
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(card.querySelector('.session-review-insight-chart-header'))
        .toBeTruthy();
      expect(card.querySelector('[data-session-insight-chart]')).toBeTruthy();
    }

    const css = readFileSync(
      'src/renderer/experimentalStories/sessionReviewSingleCardMaterial.css',
      'utf8'
    );
    expect(css).toMatch(
      /\.session-review-insight-chart-card--balanced\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*0\.75fr\)\s+minmax\(152px,\s*1\.25fr\);[^}]*min-height:\s*168px;/
    );
    expect(css).toMatch(
      /\.session-review-insight-range-row\s*\{[^}]*font-size:\s*var\(--ui-font-size-10px\);/
    );
    expect(css).toMatch(
      /\.session-review-insight-momentum-column,[\s\S]*?\.session-review-insight-leverage-row\s*\{[^}]*font-size:\s*var\(--ui-font-size-10px\);/
    );
    expect(css).toMatch(
      /\.session-review-insight-chart-header\s*\{[^}]*grid-area:\s*summary;/
    );
    expect(css).toMatch(
      /\[data-session-insight-chart\]\s*\{[^}]*grid-area:\s*plot;/
    );
  });
});
