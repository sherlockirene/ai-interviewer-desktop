import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const dataPath = resolve(reviewPlanRoot, 'useReviewPracticeSessionData.ts');
const containerPath = resolve(
  reviewPlanRoot,
  'ReviewPracticeSession.container.tsx'
);

describe('useReviewPracticeSessionData module boundary', () => {
  it('将专注页卡片与会话状态加载从容器中独立出来', () => {
    expect(existsSync(dataPath)).toBe(true);

    const dataSource = readFileSync(dataPath, 'utf8');
    const containerSource = readFileSync(containerPath, 'utf8');

    expect(dataSource).toContain(
      'export const useReviewPracticeSessionData'
    );
    expect(dataSource).toContain('getPracticeCard(cardId)');
    expect(dataSource).toContain('listPracticeAttempts(cardId)');
    expect(containerSource).toContain(
      "from './useReviewPracticeSessionData'"
    );
    expect(containerSource).not.toContain(
      'facade.getPracticeCard(cardId),\n      facade.listPracticeAttempts'
    );
  });
});
