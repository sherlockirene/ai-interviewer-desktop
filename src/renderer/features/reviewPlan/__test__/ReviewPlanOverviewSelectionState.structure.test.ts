import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const selectionPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverviewSelectionState.ts'
);
const containerPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverview.container.tsx'
);

describe('ReviewPlanOverviewSelectionState module boundary', () => {
  it('将当前计划、训练路径与生成任务选择从总览容器中独立出来', () => {
    expect(existsSync(selectionPath)).toBe(true);

    const selectionSource = readFileSync(selectionPath, 'utf8');
    const containerSource = readFileSync(containerPath, 'utf8');

    expect(selectionSource).toContain(
      'export const selectReviewPlanOverviewSelectionState'
    );
    expect(selectionSource).toContain('evaluateReviewPlanTrainingPath');
    expect(containerSource).toContain(
      "from './ReviewPlanOverviewSelectionState'"
    );
    expect(containerSource).not.toContain(
      'const selectedTrainingPath = selected'
    );
  });
});
