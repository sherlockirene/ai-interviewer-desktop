import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readSource = (path: string) =>
  readFileSync(resolve(process.cwd(), path), 'utf8');

describe('formal review practice page layout', () => {
  it('enables the focused layout only from the production practice route', () => {
    const route = readSource('src/renderer/pages/ReviewPracticePage.container.tsx');
    const shell = readSource(
      'src/renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell.tsx'
    );

    expect(route).toContain("import './ReviewPracticeQuestionFirst.css'");
    expect(route).toContain('practiceLayout="question-first"');
    expect(shell).toContain('data-review-practice-layout={practiceLayout}');
  });

  it('reorders the active answer workspace only before the reference is revealed', () => {
    const styles = readSource(
      'src/renderer/pages/ReviewPracticeQuestionFirst.css'
    );

    expect(styles).toMatch(
      /data-review-practice-layout=['"]question-first['"]\]:has\([\s\S]*?data-practice-reference-visibility=['"]hidden['"]/
    );
    expect(styles).toContain('grid-template-columns: minmax(0, 1fr)');
    expect(styles).not.toContain(
      '[data-practice-reference-visibility="revealed"]'
    );
  });

  it('styles the question content node even when audio evidence follows it', () => {
    const questionArea = readSource(
      'src/renderer/features/interview/ui/QuestionArea/QuestionArea.tsx'
    );
    const styles = readSource(
      'src/renderer/pages/ReviewPracticeQuestionFirst.css'
    );

    expect(questionArea).toContain('data-question-area-content');
    expect(styles).toMatch(
      /\[data-question-area-surface=['"]qa-card['"]\]\s*\[data-question-area-content\][\s\S]*?font-size:\s*clamp\(1\.5rem,\s*1\.9vw,\s*1\.7rem\)/
    );
  });

  it('keeps the approved centered reveal stack when the answer layout wraps card sections', () => {
    const styles = readSource(
      'src/renderer/features/reviewPlan/ui/practice/PracticeCard.css'
    );

    expect(styles).toMatch(
      /data-practice-answer-layout=['"]answering['"][\s\S]*?data-practice-reveal-controls[\s\S]*?display:\s*flex/
    );
    expect(styles).toContain('flex-direction: column');
    expect(styles).toContain('align-items: center');
    expect(styles).toContain('justify-content: center');
    expect(styles).toContain('max-width: 68rem');
  });
});
