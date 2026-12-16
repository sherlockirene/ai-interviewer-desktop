import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('ReviewPlanJourney Story structure', () => {
  it('复用已验收页面组件与 fixture，不接入真实 AI、STT 或持久化服务', () => {
    const storyPath = path.resolve(
      process.cwd(),
      'src/renderer/features/reviewPlan/ui/journey/__storybooks__/ReviewPlanJourney.stories.tsx'
    );
    const harnessPath = path.resolve(
      process.cwd(),
      'src/renderer/features/reviewPlan/ui/journey/__storybooks__/ReviewPlanJourneyHarness.tsx'
    );
    const source = `${fs.readFileSync(storyPath, 'utf8')}\n${fs.readFileSync(harnessPath, 'utf8')}`;

    expect(source).toContain('ReviewDirectionSection');
    expect(source).toContain('PlanDestinationDialog');
    expect(source).toContain('ReviewPlanOverview');
    expect(source).toContain('CardGrowthDetail');
    expect(source).toContain('PlanAdjustmentSummary');
    expect(source).toContain('reviewDirectionReadyFixture');
    expect(source).toContain('reviewPlanOverviewReadyFixture');
    expect(source).not.toMatch(/generateAnswer|LangGraph|STT_START|reviewPlanFacade|Repository/);
  });
});
