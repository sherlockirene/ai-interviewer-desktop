import { describe, expect, it, vi } from 'vitest';

const formatAnswerTextSpy = vi.fn(() => 'formatted-by-shared-semantics');

vi.mock('../ai/answerSemantics', async () => {
  const actual = await vi.importActual<
    typeof import('../ai/answerSemantics')
  >('../ai/answerSemantics');
  return {
    ...actual,
    formatAnswerText: formatAnswerTextSpy,
  };
});

describe('InterviewAiSnapshotService formatter contract', () => {
  it('uses shared formatAnswerText when writing completed snapshot', async () => {
    const { SessionInterviewCardSource } = await import(
      '../../cards/SessionInterviewCardSource'
    );
    const { InterviewAiSnapshotService } = await import(
      '../coordinator/handlers/interviewAiSnapshotService'
    );

    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-1',
        questionText: 'Q1',
        createdAt: 1,
      },
    ]);
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify: vi.fn(),
    });

    service.recordCompletedAnswerSnapshot({
      status: 'completed',
      generation: 1,
      question: 'Q1',
      cardId: 'card-1',
      answer: {
        summary: 'Summary',
        keyPoints: ['Point 1'],
        explanation: 'Explanation',
      },
      performance: {
        totalDurationMs: 1000,
        streamDeltaCount: 10,
        streamFallbackOccurred: false,
      },
    });
    await Promise.resolve();

    expect(formatAnswerTextSpy).toHaveBeenCalledTimes(1);
    expect(sessionCardSource.getById('card-1')).toMatchObject({
      cardId: 'card-1',
      answerText: 'formatted-by-shared-semantics',
    });
  });
});
