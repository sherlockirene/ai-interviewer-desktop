// 独立专注复习页异常状态 Story 覆盖测试。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const storyPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/practicePage/__storybooks__/ReviewPracticePageStates.stories.tsx'
);

describe('ReviewPracticePageStates story structure', () => {
  it('覆盖恢复、保存和安全退出的五类状态', () => {
    expect(existsSync(storyPath)).toBe(true);
    const source = readFileSync(storyPath, 'utf8');

    for (const storyName of [
      'RestoringSession',
      'SavingDraft',
      'SaveFailed',
      'SessionUnrecoverable',
      'SttStopFailed',
    ]) {
      expect(source).toContain(`export const ${storyName}`);
    }
    expect(source).toContain('<ReviewPracticePageShell');
    expect(source).toContain('<ReviewPracticePageState');
    expect(source).toContain('<CardGrowthDetail');
    expect(source).toContain('showSessionHeader={false}');
  });
});
