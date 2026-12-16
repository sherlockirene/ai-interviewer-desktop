// 复习工作区正常态 Story 必须提供展开与折叠两个视觉验收入口。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const storyPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/workspace/__storybooks__/ReviewPlanWorkspaceShell.stories.tsx'
);

describe('ReviewPlanWorkspaceShell story structure', () => {
  it('提供展开和折叠正常态且复用现有计划总览', () => {
    expect(existsSync(storyPath)).toBe(true);
    const source = existsSync(storyPath) ? readFileSync(storyPath, 'utf8') : '';
    expect(source).toContain('export const Expanded');
    expect(source).toContain('export const Collapsed');
    expect(source).toContain('ReviewPlanOverview');
    expect(source).toContain('data-native-window-controls');
    expect(source).not.toContain('ReviewPlanPageContainer');
  });
});
