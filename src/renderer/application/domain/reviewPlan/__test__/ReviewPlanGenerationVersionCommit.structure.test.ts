import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const commitPath = resolve(
  reviewPlanRoot,
  'ReviewPlanGenerationVersionCommit.ts'
);
const executorPath = resolve(reviewPlanRoot, 'ReviewPlanGenerationExecutor.ts');

describe('ReviewPlanGenerationVersionCommit module boundary', () => {
  it('将校验后的版本提交从生成执行器中独立出来', () => {
    expect(existsSync(commitPath)).toBe(true);

    const commitSource = readFileSync(commitPath, 'utf8');
    const executorSource = readFileSync(executorPath, 'utf8');

    expect(commitSource).toContain(
      'export const createReviewPlanGenerationVersionCommit'
    );
    expect(commitSource).toContain('commitPlanVersion');
    expect(executorSource).toContain(
      "from './ReviewPlanGenerationVersionCommit'"
    );
    expect(executorSource).not.toContain('persistValidatedPlan: async state =>');
  });
});
