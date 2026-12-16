import { describe, expect, it } from 'vitest';

import { buildReplayCardCopyText } from '../cardActions';

describe('buildReplayCardCopyText', () => {
  it('copies question and answer', () => {
    expect(
      buildReplayCardCopyText({
        questionText: 'What is caching?',
        answer: {
          summary: 'Caching stores reusable data.',
          keyPoints: [],
          explanation: '',
        },
      })
    ).toBe('问题：\nWhat is caching?\n\n答案：\nCaching stores reusable data.');
  });

  it('copies every visible answer section on the card', () => {
    expect(
      buildReplayCardCopyText({
        questionText: 'What is caching?',
        answer: {
          summary: 'Caching stores reusable data.',
          keyPoints: ['Avoid repeated work.', 'Reduce latency.'],
          explanation: 'Cached values should expire when they become stale.',
        },
      })
    ).toBe(
      [
        '问题：',
        'What is caching?',
        '',
        '答案：',
        'Caching stores reusable data.',
        '',
        '要点：',
        '- Avoid repeated work.',
        '- Reduce latency.',
        '',
        '解释：',
        'Cached values should expire when they become stale.',
      ].join('\n')
    );
  });

  it('marks missing answer', () => {
    expect(
      buildReplayCardCopyText({
        questionText: 'What is caching?',
        answer: undefined,
      })
    ).toBe('问题：\nWhat is caching?\n\n答案：\n（暂无答案）');
  });
});
