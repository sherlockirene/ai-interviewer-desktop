import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const statePath = resolve(
  reviewPlanRoot,
  'useReviewPlanOverviewPracticeState.ts'
);
const containerPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverview.container.tsx'
);

describe('useReviewPlanOverviewPracticeState module boundary', () => {
  it('将总览的复习队列、可恢复会话和提醒状态集中到一个 hook', () => {
    expect(existsSync(statePath)).toBe(true);

    const stateSource = readFileSync(statePath, 'utf8');
    const containerSource = readFileSync(containerPath, 'utf8');

    expect(stateSource).toContain(
      'export const useReviewPlanOverviewPracticeState'
    );
    expect(stateSource).toContain('useReviewActionReminder');
    expect(containerSource).toContain(
      "from './useReviewPlanOverviewPracticeState'"
    );
    expect(containerSource).not.toContain('useReviewActionReminder({');
  });
});
