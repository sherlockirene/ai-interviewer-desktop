// 中文：确保回答材质实验只调整回答区表面，不复制生产业务逻辑。
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const storyPath =
  'src/renderer/experimentalStories/InterviewAnswerMaterialPolish.stories.tsx';
const stylesPath =
  'src/renderer/experimentalStories/interviewAnswerMaterialPolish.css';

const sourceIfPresent = (path: string) =>
  existsSync(path) ? readFileSync(path, 'utf8') : '';

describe('InterviewAnswerMaterialPolish story', () => {
  it('uses production answer components for the before/after comparison', () => {
    const story = sourceIfPresent(storyPath);

    expect(story).toContain('CandidateAnswerEditor');
    expect(story).toContain('AnswerAreaResult');
    expect(story).toContain('data-answer-material-version={version}');
  });

  it('scopes the quieter editor surface and removes only the QA answer divider', () => {
    const styles = sourceIfPresent(stylesPath);

    expect(styles).toMatch(
      /\.interview-answer-material-after[^}]*textarea\.ui-field/s
    );
    expect(styles).toMatch(/background:\s*transparent/);
    expect(styles).toMatch(/border-top-width:\s*0/);
  });

  it('lets the candidate answer editor grow with its text before scrolling', () => {
    const styles = sourceIfPresent(stylesPath);

    expect(styles).toMatch(/field-sizing:\s*content/);
    expect(styles).toMatch(/min-height:\s*2lh/);
    expect(styles).toMatch(/max-height:\s*18rem/);
  });
});
