import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const storyPath =
  'src/renderer/experimentalStories/ReviewPracticeBeforeReveal.stories.tsx';
const stylesPath =
  'src/renderer/experimentalStories/reviewPracticeBeforeReveal.css';

const source = (path: string) =>
  existsSync(path) ? readFileSync(path, 'utf8') : '';

describe('ReviewPracticeBeforeReveal experiment', () => {
  it('keeps the production review shell and practice card as the interactive source', () => {
    const story = source(storyPath);

    expect(story).toContain('ReviewPracticePageShell');
    expect(story).toContain('CardGrowthDetail');
    expect(story).toContain('cardGrowthBeforeRevealFixture');
    expect(story).toContain('data-review-practice-before-reveal');
  });

  it('defaults to a full desktop-app viewport and keeps the split variant for comparison', () => {
    const story = source(storyPath);

    expect(story).toContain("value: 'reviewDesktop'");
    expect(story).toContain("width: '1600px'");
    expect(story).toContain("height: '900px'");
    expect(story).toContain('data-practice-layout={layout}');
    expect(story).toContain("args: { layout: 'question-first' }");
    expect(story).toContain("type: 'inline-radio'");
    expect(story).toContain('export const FocusedWorkspace');
    expect(story).toContain('export const SplitWorkspace');
  });

  it('renders the Chinese sample scenario in Chinese regardless of browser locale', () => {
    const story = source(storyPath);

    expect(story).toContain("await i18n.changeLanguage('zh-CN')");
  });

  it('keeps both layout overrides isolated to this experiment', () => {
    const styles = source(stylesPath);

    expect(styles).toContain('.review-practice-before-reveal');
    expect(styles).toContain('[data-card-viewport-surface]');
    expect(styles).toContain('[data-practice-layout="question-first"]');
    expect(styles).toContain('[data-practice-layout="split"]');
    expect(styles).toMatch(/min-height:\s*100%/);
    expect(styles).toMatch(/grid-template-columns:\s*minmax\(0,\s*0\.78fr\)\s+minmax\(0,\s*1\.22fr\)/);
    expect(styles).toMatch(/min-height:\s*clamp\(18rem/);
  });
});
