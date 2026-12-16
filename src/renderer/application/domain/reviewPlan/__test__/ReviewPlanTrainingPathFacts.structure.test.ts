import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const factsPath = resolve(reviewPlanRoot, 'ReviewPlanTrainingPathFacts.ts');
const evaluatorPath = resolve(
  reviewPlanRoot,
  'ReviewPlanTrainingPathEvaluator.ts'
);

describe('ReviewPlanTrainingPathFacts module boundary', () => {
  it('将阶段映射、历史聚合与考试结果归一化从评估器中独立出来', () => {
    expect(existsSync(factsPath)).toBe(true);

    const factsSource = readFileSync(factsPath, 'utf8');
    const evaluatorSource = readFileSync(evaluatorPath, 'utf8');

    expect(factsSource).toContain('export const resolvePathStages');
    expect(factsSource).toContain('export const normalizeExamResults');
    expect(evaluatorSource).toContain(
      "from './ReviewPlanTrainingPathFacts'"
    );
    expect(evaluatorSource).not.toContain('const attemptsByCard =');
  });
});
