import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const statePath = resolve(
  reviewPlanRoot,
  'useReviewPlanOverviewAdjustmentState.ts'
);
const containerPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverview.container.tsx'
);

describe('useReviewPlanOverviewAdjustmentState module boundary', () => {
  it('将调整输入、恢复重试和失败游标状态从总览容器中独立出来', () => {
    expect(existsSync(statePath)).toBe(true);

    const stateSource = readFileSync(statePath, 'utf8');
    const containerSource = readFileSync(containerPath, 'utf8');

    expect(stateSource).toContain(
      'export const useReviewPlanOverviewAdjustmentState'
    );
    expect(stateSource).toContain('createReviewPlanAdjustmentRecoveryActions');
    expect(containerSource).toContain(
      "from './useReviewPlanOverviewAdjustmentState'"
    );
    expect(containerSource).not.toContain(
      'const runRecoveryAction = async'
    );
  });
});
