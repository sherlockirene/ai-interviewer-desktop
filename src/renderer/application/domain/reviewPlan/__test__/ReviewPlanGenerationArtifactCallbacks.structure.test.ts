import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const callbacksPath = resolve(
  reviewPlanRoot,
  'ReviewPlanGenerationArtifactCallbacks.ts'
);
const executorPath = resolve(reviewPlanRoot, 'ReviewPlanGenerationExecutor.ts');

describe('ReviewPlanGenerationArtifactCallbacks module boundary', () => {
  it('将 AI 产物生成与兜底持久化回调从执行器中独立出来', () => {
    expect(existsSync(callbacksPath)).toBe(true);

    const callbacksSource = readFileSync(callbacksPath, 'utf8');
    const executorSource = readFileSync(executorPath, 'utf8');

    expect(callbacksSource).toContain(
      'export const createReviewPlanGenerationArtifactCallbacks'
    );
    expect(callbacksSource).toContain('generateAndPersistArtifact');
    expect(callbacksSource).toContain('createAndPersistFallbackArtifact');
    expect(executorSource).toContain(
      "from './ReviewPlanGenerationArtifactCallbacks'"
    );
    expect(executorSource).not.toContain('const aiUserOverrides');
  });
});
