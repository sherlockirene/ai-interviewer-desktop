import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const proxyFiles = [
  'ui/overview/ReviewPlanOverview.tsx',
  'ui/overview/ReviewQueuePanel.tsx',
  'ui/practice/PracticeRatingControls.tsx',
  'ui/overview/ReviewPlanOverviewStatus.tsx',
  'ui/overview/ReviewPlanActionCenter.tsx',
  'ui/overview/ReviewPlanCompleteness.tsx',
  'ui/overview/ReviewPlanReport.tsx',
  'ui/overview/ReviewPlanStages.tsx',
  'ui/overview/ReviewQueueEntryActions.tsx',
  'ui/overview/ReviewTodayActivityMatrix.tsx',
];

describe('review plan copy structure', () => {
  it('routes core UI copy through the reviewPlan namespace proxy', () => {
    for (const relativePath of proxyFiles) {
      const source = readFileSync(resolve(reviewPlanRoot, relativePath), 'utf8');
      expect(source, relativePath).toContain(
        "createI18nTextProxy('reviewPlan'"
      );
      expect(source, relativePath).not.toMatch(/const TEXT = \{/);
    }
  });
});
