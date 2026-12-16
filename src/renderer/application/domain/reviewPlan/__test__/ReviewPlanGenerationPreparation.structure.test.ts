import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const preparationPath = resolve(
  reviewPlanRoot,
  'ReviewPlanGenerationPreparation.ts'
);
const executorPath = resolve(reviewPlanRoot, 'ReviewPlanGenerationExecutor.ts');

describe('ReviewPlanGenerationPreparation module boundary', () => {
  it('将预算归一化和阶段骨架准备从执行器中独立出来', () => {
    expect(existsSync(preparationPath)).toBe(true);

    const preparationSource = readFileSync(preparationPath, 'utf8');
    const executorSource = readFileSync(executorPath, 'utf8');

    expect(preparationSource).toContain('export const normalizePositiveInteger');
    expect(preparationSource).toContain('export const createReviewPlanStageSkeleton');
    expect(executorSource).toContain(
      "from './ReviewPlanGenerationPreparation'"
    );
    expect(executorSource).not.toContain('const createStagePolicySummary');
  });
});
