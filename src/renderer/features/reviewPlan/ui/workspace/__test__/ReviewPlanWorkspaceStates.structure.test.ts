// 复习工作区非正常态 Story 覆盖测试。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const storyPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/workspace/__storybooks__/ReviewPlanWorkspaceStates.stories.tsx'
);

describe('ReviewPlanWorkspaceStates story structure', () => {
  it('覆盖工作区要求的七类原位状态', () => {
    expect(existsSync(storyPath)).toBe(true);
    const source = readFileSync(storyPath, 'utf8');

    for (const storyName of [
      'NoPlans',
      'LoadFailed',
      'SearchNoResults',
      'SingleGroupExpanded',
      'BulkSelection',
      'BatchPartialFailure',
      'GenerationFailed',
    ]) {
      expect(source).toContain(`export const ${storyName}`);
    }
    expect(source).toContain('<ReviewPlanWorkspaceShell');
    expect(source).toContain('<ReviewPlanWorkspaceState');
    expect(source).toContain('data-native-window-controls');
  });
});
