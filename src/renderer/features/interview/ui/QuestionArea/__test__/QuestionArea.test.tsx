// Unit tests for QuestionArea placeholder rendering.
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';

import { QuestionArea } from 'renderer/features/interview/ui';

describe('QuestionArea', () => {
  it('renders placeholder and action label when empty', () => {
    const html = renderToString(
      <QuestionArea
        finalizedQuestion={null}
        onGenerateAnswer={() => undefined}
      />
    );

    expect(/Type or paste the question here\.|在此输入或粘贴问题。/.test(html)).toBe(
      true
    );
    expect(/Regenerate Answer|重新生成回答/.test(html)).toBe(true);
  });

  it('renders helper text for manual edits', () => {
    const html = renderToString(
      <QuestionArea
        finalizedQuestion="Raw question"
        onGenerateAnswer={() => undefined}
      />
    );

    expect(/Double-click to edit question\.|双击可编辑问题。/.test(html)).toBe(
      true
    );
    expect(/Edit|编辑/.test(html)).toBe(true);
    expect(html).toContain('Raw question');
  });

  it('QA 问题区与答案区共享同一张卡片表面', () => {
    const html = renderToString(
      <QuestionArea
        finalizedQuestion="QA question"
        onGenerateAnswer={() => undefined}
        surfaceVariant="qa-card"
      />
    );

    expect(html).toContain('data-question-area-surface="qa-card"');
    expect(html).not.toContain('rounded-xl px-2.5 bg-zinc');
  });
});
