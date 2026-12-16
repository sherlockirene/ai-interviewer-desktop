// 复习计划的视觉验收 Story 必须与正式应用共享明暗主题表面。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const STORY_PATHS = [
  '../../growth/__storybooks__/CardGrowthDetail.stories.tsx',
  '../../workspace/__storybooks__/ReviewPlanWorkspaceShell.stories.tsx',
  '../../overview/__storybooks__/ReviewPlanScheduleExplanation.stories.tsx',
  '../../directions/__storybooks__/ReviewPlanGenerationOverlay.stories.tsx',
  '../../practice/__storybooks__/PracticeCard.stories.tsx',
  '../../practicePage/__storybooks__/ReviewPracticePageShell.stories.tsx',
  '../../practicePage/__storybooks__/ReviewPracticePageStates.stories.tsx',
  '../../workspace/__storybooks__/ReviewPlanWorkspaceStates.stories.tsx',
  '../../overview/__storybooks__/ReviewPlanOverview.stories.tsx',
  '../../overview/__storybooks__/ReviewPlanDeleteDialog.stories.tsx',
  '../../overview/__storybooks__/ReviewActionReminderDialog.stories.tsx',
  '../../adjustment/__storybooks__/PlanAdjustment.stories.tsx',
  '../../directions/__storybooks__/ReviewDirectionSection.stories.tsx',
  '../__storybooks__/ReviewPlanJourney.stories.tsx',
];

describe('ReviewPlan Story theme surfaces', () => {
  it.each(STORY_PATHS)('%s follows the application theme', relativePath => {
    const path = resolve(
      process.cwd(),
      'src/renderer/features/reviewPlan/ui/journey/__test__',
      relativePath
    );
    const source = readFileSync(path, 'utf8');

    expect(source).toContain('ThemeScope');
    expect(source).toContain('context.globals.darkMode');
    expect(source).not.toContain('bg-zinc-950');
  });
});
