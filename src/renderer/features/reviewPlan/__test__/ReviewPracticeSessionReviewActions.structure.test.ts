import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const actionsPath = resolve(
  reviewPlanRoot,
  'useReviewPracticeSessionReviewActions.ts'
);
const containerPath = resolve(
  reviewPlanRoot,
  'ReviewPracticeSession.container.tsx'
);

describe('useReviewPracticeSessionReviewActions module boundary', () => {
  it('将题内 AI 复盘的重试、取消和揭晓动作从专注容器中独立出来', () => {
    expect(existsSync(actionsPath)).toBe(true);

    const actionsSource = readFileSync(actionsPath, 'utf8');
    const containerSource = readFileSync(containerPath, 'utf8');

    expect(actionsSource).toContain(
      'export const useReviewPracticeSessionReviewActions'
    );
    expect(actionsSource).toContain('reviewBeforeGenerationRef');
    expect(containerSource).toContain(
      "from './useReviewPracticeSessionReviewActions'"
    );
    expect(containerSource).not.toContain('onRetryAttemptReview={async');
  });
});
