import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const reviewPlanRoot = resolve(__dirname, '..');
const actionsPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverviewActionState.ts'
);
const containerPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverview.container.tsx'
);
const mainBranchPath = resolve(
  reviewPlanRoot,
  'ReviewPlanOverviewMainBranch.tsx'
);

describe('ReviewPlanOverviewActionState module boundary', () => {
  it('将总览动作组装从页面容器中独立出来', () => {
    expect(existsSync(actionsPath)).toBe(true);

    const actionsSource = readFileSync(actionsPath, 'utf8');
    const containerSource = readFileSync(containerPath, 'utf8');
    const mainBranchSource = readFileSync(mainBranchPath, 'utf8');

    expect(actionsSource).toContain(
      'export const createReviewPlanOverviewActionState'
    );
    expect(actionsSource).toContain('createReviewPlanGenerationActions');
    expect(containerSource).toContain(
      "from './ReviewPlanOverviewMainBranch'"
    );
    expect(mainBranchSource).toContain(
      "from './ReviewPlanOverviewActionState'"
    );
    expect(containerSource).not.toContain('createReviewPlanStartAction({');
    expect(containerSource).not.toContain(
      'const startConsolidationRound = () =>'
    );
  });
});
