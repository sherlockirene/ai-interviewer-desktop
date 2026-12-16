// Tests for the answer snapshot extension capability.
import { describe, expect, it } from 'vitest';

import type { InterviewViewState } from '../../types/InterviewApplicationTypes';
import { createAnswerSnapshotExtension } from '../extensions/answerSnapshotExtension';

const baseViewState: InterviewViewState = {
  status: 'generated',
  stt: {
    status: 'idle',
  },
  ai: {
    status: 'completed',
    generation: 1,
    question: 'Explain eventual consistency.',
    answer: {
      summary: 'It allows temporary divergence for availability.',
      keyPoints: ['Replication lag', 'Read-your-writes'],
      explanation: 'Consistency is achieved over time across replicas.',
    },
    performance: {
      totalDurationMs: 1000,
      streamDeltaCount: 10,
      streamFallbackOccurred: false,
    },
  },
};

describe('answerSnapshotExtension', () => {
  it('formats a markdown snapshot from view state', () => {
    const extension = createAnswerSnapshotExtension();
    const context = { getViewState: () => baseViewState };
    const markdown = extension.execute?.(
      { intent: 'ANSWER_SNAPSHOT_EXPORT' },
      context
    );

    expect(markdown).toContain('# Interview Answer Snapshot');
    expect(markdown).toContain('## Question');
    expect(markdown).toContain('Explain eventual consistency.');
    expect(markdown).toContain('## Summary');
    expect(markdown).toContain('## Key Points');
    expect(markdown).toContain('- Replication lag');
    expect(markdown).toContain('## Explanation');
    expect(markdown).toContain('## Status');
  });

  it('falls back to empty markers when data is missing', () => {
    const extension = createAnswerSnapshotExtension();
    const viewState: InterviewViewState = {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
    };
    const context = { getViewState: () => viewState };
    const markdown = extension.execute?.(
      { intent: 'ANSWER_SNAPSHOT_EXPORT' },
      context
    );

    expect(markdown).toContain('(empty)');
    expect(markdown).toContain('- (none)');
  });

  it('rejects unsupported intents', () => {
    const extension = createAnswerSnapshotExtension();
    const context = { getViewState: () => baseViewState };

    expect(() => extension.execute?.({ intent: 'UNKNOWN' }, context)).toThrow(
      'Unsupported extension intent.'
    );
  });
});
