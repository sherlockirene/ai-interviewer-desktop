import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const modelPath = resolve(reviewPlanRoot, 'ReviewPlanOverviewModelState.ts');
const containerPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverview.container.tsx'
);

describe('ReviewPlanOverviewModelState module boundary', () => {
  it('将总览模型选择和调整状态合成从容器中独立出来', () => {
    expect(existsSync(modelPath)).toBe(true);

    const modelSource = readFileSync(modelPath, 'utf8');
    const containerSource = readFileSync(containerPath, 'utf8');

    expect(modelSource).toContain(
      'export const selectReviewPlanOverviewModelState'
    );
    expect(modelSource).toContain('mapReviewPlanBundleToOverview');
    expect(modelSource).toContain('adjustment');
    expect(containerSource).toContain(
      "from './ReviewPlanOverviewModelState'"
    );
    expect(containerSource).not.toContain('const generationJobToShow');
  });
});
