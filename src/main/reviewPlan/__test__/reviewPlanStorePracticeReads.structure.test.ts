import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const readsPath = resolve(reviewPlanRoot, 'reviewPlanStorePracticeReads.ts');
const catalogPath = resolve(reviewPlanRoot, 'reviewPlanStoreCatalog.ts');

describe('reviewPlanStorePracticeReads module boundary', () => {
  it('将练习、FSRS 与考试读取从计划目录中独立出来', () => {
    expect(existsSync(readsPath)).toBe(true);

    const readsSource = readFileSync(readsPath, 'utf8');
    const catalogSource = readFileSync(catalogPath, 'utf8');

    expect(readsSource).toContain(
      'export const createReviewPlanStorePracticeReads'
    );
    expect(readsSource).toContain('listPracticeAttempts');
    expect(readsSource).toContain('listExamResults');
    expect(catalogSource).toContain(
      "from './reviewPlanStorePracticeReads'"
    );
    expect(catalogSource).not.toContain('const listPracticeAttempts = async');
  });
});
