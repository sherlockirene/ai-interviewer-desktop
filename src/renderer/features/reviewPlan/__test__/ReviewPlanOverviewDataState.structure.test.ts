import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const statePath = resolve(reviewPlanRoot, 'useReviewPlanOverviewDataState.ts');
const containerPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverview.container.tsx'
);

describe('useReviewPlanOverviewDataState module boundary', () => {
  it('将总览数据状态与加载刷新从容器中独立出来', () => {
    expect(existsSync(statePath)).toBe(true);

    const stateSource = readFileSync(statePath, 'utf8');
    const containerSource = readFileSync(containerPath, 'utf8');

    expect(stateSource).toContain(
      'export const useReviewPlanOverviewDataState'
    );
    expect(stateSource).toContain('loadReviewPlanOverviewData');
    expect(containerSource).toContain(
      "from './useReviewPlanOverviewDataState'"
    );
    expect(containerSource).not.toContain(
      'const [bundles, setBundles] = React.useState'
    );
  });
});
