import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const routeStatePath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverviewPracticeRouteState.ts'
);
const containerPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverview.container.tsx'
);

describe('ReviewPlanOverviewPracticeRouteState module boundary', () => {
  it('将专注页队列游标与模式准入判断从总览容器中独立出来', () => {
    expect(existsSync(routeStatePath)).toBe(true);

    const routeStateSource = readFileSync(routeStatePath, 'utf8');
    const containerSource = readFileSync(containerPath, 'utf8');

    expect(routeStateSource).toContain(
      'export const selectReviewPlanOverviewPracticeRouteState'
    );
    expect(routeStateSource).toContain('currentQueueIndex');
    expect(routeStateSource).toContain('canOpenExamPractice');
    expect(containerSource).toContain(
      "from './ReviewPlanOverviewPracticeRouteState'"
    );
    expect(containerSource).not.toContain('const persistedSessionQueueCardIds');
  });
});
