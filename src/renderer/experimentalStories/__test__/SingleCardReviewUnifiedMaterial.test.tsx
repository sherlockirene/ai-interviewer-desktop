// @vitest-environment jsdom
// 中文：确保统一材质实验复用生产内容，并且只改变卡片表面处理。
import * as React from 'react';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': 'chart-frame' }, children),
}));

import meta, * as reviewStories from '../SingleCardReviewReadingFlow.stories';

const readMaterialStyles = () =>
  readFileSync(
    'src/renderer/experimentalStories/singleCardReviewReadingFlowUnifiedMaterial.css',
    'utf8',
  );
const roots: Array<ReturnType<typeof createRoot>> = [];
const containers: HTMLElement[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  for (const container of containers.splice(0)) container.remove();
});

describe('single-card review unified material experiment', () => {
  it('adds a separate story using the shared production review content', () => {
    expect(reviewStories.UnifiedPolishedMaterial.args?.palette).toBe(
      'unified-polished',
    );
    expect(reviewStories.UnifiedPolishedMaterial.name).toBeTruthy();

    const container = document.createElement('div');
    document.body.appendChild(container);
    containers.push(container);

    const root = createRoot(container);
    roots.push(root);
    const ReviewStory = meta.component as React.ComponentType<{
      palette?: string;
    }>;

    act(() =>
      root.render(
        React.createElement(ReviewStory, { palette: 'unified-polished' }),
      ),
    );

    expect(
      container
        .querySelector('[data-single-card-review-reading-flow]')
        ?.getAttribute('data-reading-palette'),
    ).toBe('unified-polished');
    expect(container.querySelectorAll('[data-single-card-chart]')).toHaveLength(
      4,
    );
    expect(container.querySelectorAll('[data-reading-summary-card]')).toHaveLength(
      3,
    );
    expect(
      container.querySelectorAll('.candidate-review-diagnosis-copy__entry'),
    ).toHaveLength(4);
    expect(container.querySelector('[data-dimension-rewrite]')).not.toBeNull();
    expect(container.querySelector('[data-full-rewrite]')).not.toBeNull();
  });

  it('uses one raised surface in both themes with restrained material details', () => {
    const materialStyles = readMaterialStyles();
    expect(materialStyles.match(/--reading-surface:\s*var\(--ui-surface-raised\)/g))
      .toHaveLength(2);
    expect(materialStyles).toContain('[data-theme-mode="light"]');
    expect(materialStyles).toContain('[data-theme-mode="dark"]');
    expect(materialStyles).toContain(
      'background-color: var(--reading-surface)',
    );
    expect(materialStyles).toContain('border-color: var(--reading-border)');
    expect(materialStyles).toContain('var(--reading-material-shadow)');
    expect(materialStyles).toMatch(
      /inset 0 1px 0\s+var\(--reading-material-highlight\)/,
    );
    expect(materialStyles).not.toMatch(/linear-gradient|radial-gradient/i);
    expect(materialStyles).not.toMatch(/background(?:-color)?:\s*#[\da-f]{3,8}/i);

    const selectors = Array.from(
      materialStyles.matchAll(/([^{}]+)\{/g),
      match => match[1].trim(),
    ).filter(selector => !selector.startsWith('@'));
    expect(selectors.length).toBeGreaterThan(2);
    expect(
      selectors.every(selector =>
        selector.includes(
          '.single-card-review-reading-flow[data-reading-palette="unified-polished"]',
        ),
      ),
    ).toBe(true);
  });

  it('groups larger dimension rings with responsive spacing', () => {
    const materialStyles = readMaterialStyles();
    expect(materialStyles).toContain(
      '--reading-insight-ring-size: clamp(144px, 30cqw, 176px)',
    );
    expect(materialStyles).toContain(
      '--reading-insight-ring-gap: clamp(16px, 3cqw, 32px)',
    );
    expect(materialStyles).toMatch(
      /grid-template-columns:\s*repeat\(\s*3,\s*minmax\(0,\s*1fr\)\s*\)/,
    );
    expect(materialStyles).toContain('width: 100%');
    expect(materialStyles).toContain('justify-content: stretch');
    expect(materialStyles).toContain(
      '--reading-insight-ring-size: clamp(96px, 27cqw, 120px)',
    );
    expect(materialStyles).toContain(
      '--reading-insight-ring-gap: clamp(8px, 2cqw, 14px)',
    );
    expect(materialStyles).toContain('@container reading-inspector (max-width: 280px)');
    expect(materialStyles).toMatch(
      /\.reading-flow-radar__metrics\s*\{[^}]*justify-content:\s*stretch/s,
    );
  });
});
