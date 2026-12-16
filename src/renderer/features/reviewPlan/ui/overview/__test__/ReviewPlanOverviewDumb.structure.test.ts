import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const overviewPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/overview/ReviewPlanOverview.tsx'
);

describe('ReviewPlanOverview dumb component boundary', () => {
  it('只接收 ViewState 和回调，不持有领域服务或业务状态', () => {
    const source = readFileSync(overviewPath, 'utf8');

    expect(source).toContain('ReviewPlanOverviewViewState');
    expect(source).not.toContain('ReviewPlanFacade');
    expect(source).not.toContain('useState');
    expect(source).not.toContain('model.nextAction.action');
    expect(source).not.toContain('model.queueState ===');
  });
});
