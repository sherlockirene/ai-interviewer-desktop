import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const practiceWritesPath = resolve(
  reviewPlanRoot,
  'reviewPlanStorePracticeWrites.ts'
);
const writesPath = resolve(reviewPlanRoot, 'reviewPlanStoreWrites.ts');

describe('reviewPlanStorePracticeWrites module boundary', () => {
  it('将练习事实与调度写入从计划版本写入工厂中独立出来', () => {
    expect(existsSync(practiceWritesPath)).toBe(true);

    const practiceWritesSource = readFileSync(practiceWritesPath, 'utf8');
    const writesSource = readFileSync(writesPath, 'utf8');

    expect(practiceWritesSource).toContain(
      'export const createReviewPlanStorePracticeWrites'
    );
    expect(practiceWritesSource).toContain('commitPracticeReview');
    expect(practiceWritesSource).toContain('saveGenerationJob');
    expect(writesSource).toContain(
      "from './reviewPlanStorePracticeWrites'"
    );
    expect(writesSource).not.toContain('const commitPracticeReview = async');
    expect(writesSource).not.toContain('const saveGenerationJob = async');
  });
});
