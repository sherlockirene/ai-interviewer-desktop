import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const policyPath = resolve(reviewPlanRoot, 'ReviewPlanGenerationJobPolicy.ts');
const lifecyclePath = resolve(
  reviewPlanRoot,
  'ReviewPlanGenerationLifecycle.ts'
);

describe('ReviewPlanGenerationJobPolicy module boundary', () => {
  it('将生成任务状态与重试快照策略从生命周期协调器中独立出来', () => {
    expect(existsSync(policyPath)).toBe(true);

    const policySource = readFileSync(policyPath, 'utf8');
    const lifecycleSource = readFileSync(lifecyclePath, 'utf8');

    expect(policySource).toContain(
      'export const isReviewPlanGenerationInProgress'
    );
    expect(policySource).toContain(
      'export const createRestartGenerationJob'
    );
    expect(lifecycleSource).toContain(
      "from './ReviewPlanGenerationJobPolicy'"
    );
    expect(lifecycleSource).not.toContain(
      'const REVIEW_PLAN_GENERATION_IN_PROGRESS_STATUSES'
    );
  });
});
