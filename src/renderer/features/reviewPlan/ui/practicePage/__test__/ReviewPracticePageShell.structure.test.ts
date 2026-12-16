// 独立专注复习正常态 Story 的复用与页面边界结构测试。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const storyPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/practicePage/__storybooks__/ReviewPracticePageShell.stories.tsx'
);
const statesStoryPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/practicePage/__storybooks__/ReviewPracticePageStates.stories.tsx'
);

describe('ReviewPracticePageShell story structure', () => {
  it('同时提供未揭晓与揭晓成长态并复用现有卡片组件', () => {
    expect(existsSync(storyPath)).toBe(true);
    const source = readFileSync(storyPath, 'utf8');

    expect(source).toContain('export const Unrevealed');
    expect(source).toContain('export const RevealedGrowth');
    expect(source).toContain('<CardGrowthDetail');
    expect(source).toContain('practiceLayout="question-first"');
    expect(source).toContain('showSessionHeader={false}');
    expect(source).not.toContain('onReturnToInterview');
  });

  it('以桌面应用尺寸展示正式练习页的完整页面布局', () => {
    const source = readFileSync(storyPath, 'utf8');

    expect(source).toContain("width: '1600px'");
    expect(source).toContain("height: '900px'");
    expect(source).toContain("value: 'reviewDesktop'");
  });

  it('Chinese fixture in the normal Storybook uses Chinese UI copy', () => {
    const source = readFileSync(storyPath, 'utf8');

    expect(source).toContain("await i18n.changeLanguage('zh-CN')");
  });

  it('专注页正常与异常故事都使用明暗主题令牌', () => {
    for (const path of [storyPath, statesStoryPath]) {
      const source = readFileSync(path, 'utf8');

      expect(source).toContain('ThemeScope');
      expect(source).toContain('context.globals.darkMode');
      expect(source).toContain('bg-[var(--ui-surface-base)]');
      expect(source).not.toContain('bg-zinc-950');
    }
  });
});
