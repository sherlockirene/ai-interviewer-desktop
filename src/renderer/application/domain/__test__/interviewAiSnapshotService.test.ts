import { describe, expect, it, vi } from 'vitest';

import { SessionInterviewCardSource } from '../../cards/SessionInterviewCardSource';
import { InterviewAiSnapshotService } from '../coordinator/handlers/interviewAiSnapshotService';

describe('InterviewAiSnapshotService', () => {
  it('stores question snapshot while preserving existing card timestamp', () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-1',
        questionText: 'Original question',
        answerText: 'Original answer',
        summary: 'Original summary',
        createdAt: 123,
      },
    ]);
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify: vi.fn(),
    });

    service.recordQuestionSnapshot('Updated question', 'card-1');

    expect(sessionCardSource.getById('card-1')).toEqual({
      cardId: 'card-1',
      questionText: 'Original question',
      answerText: 'Original answer',
      summary: 'Original summary',
      createdAt: 123,
    });
  });

  it('preserves existing inputImages when recording question snapshot', () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-image-1',
        questionText: 'Original question',
        inputImages: ['app://screenshots/session-1/shot-1.png'],
        createdAt: 111,
      },
    ]);
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify: vi.fn(),
    });

    service.recordQuestionSnapshot('Updated question', 'card-image-1');

    expect(sessionCardSource.getById('card-image-1')).toMatchObject({
      cardId: 'card-image-1',
      inputImages: ['app://screenshots/session-1/shot-1.png'],
    });
  });

  it('stores completed answer snapshot without persisting replay', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-2',
        questionText: 'Question 2',
        createdAt: 456,
      },
    ]);
    const notify = vi.fn();
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify,
    });

    service.recordCompletedAnswerSnapshot({
      status: 'completed',
      generation: 1,
      question: 'Question 2',
      cardId: 'card-2',
      answer: {
        summary: 'Summary',
        keyPoints: ['Point 1', ''],
        explanation: 'Explanation',
        reasoning: 'Reasoning',
      },
      performance: {
        totalDurationMs: 1000,
        streamDeltaCount: 10,
        streamFallbackOccurred: false,
      },
    });
    await Promise.resolve();

    expect(sessionCardSource.getById('card-2')).toEqual({
      cardId: 'card-2',
      questionText: 'Question 2',
      answerText: 'Summary\nPoint 1\nExplanation',
      summary: 'Summary',
      keyPoints: ['Point 1', ''],
      explanation: 'Explanation',
      reasoning: 'Reasoning',
      answerStatus: 'done',
      createdAt: 456,
      performance: {
        totalDurationMs: 1000,
        streamDeltaCount: 10,
        streamFallbackOccurred: false,
      },
    });
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('persists partial completion marker when stream ended by cancel', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-3',
        questionText: 'Question 3',
        createdAt: 789,
      },
    ]);
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify: vi.fn(),
    });

    service.recordCompletedAnswerSnapshot({
      status: 'stopped',
      generation: 1,
      question: 'Question 3',
      cardId: 'card-3',
      answer: {
        summary: 'Partial summary',
        keyPoints: [],
        explanation: '',
      },
      stream: {
        phase: 'cancelled_partial',
        partialAnswer: {
          summary: 'Partial summary',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'done',
            keyPoints: 'done',
            explanation: 'done',
          },
        },
        deltaCount: 0,
      },
      performance: { totalDurationMs: 0, streamDeltaCount: 0, streamFallbackOccurred: false },
    });
    await Promise.resolve();

    expect(sessionCardSource.getById('card-3')).toMatchObject({
      cardId: 'card-3',
      answerText: 'Partial summary',
      answerStatus: 'partial',
    });
  });

  it('persists partial marker even when formatted answer text is empty', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-4',
        questionText: 'Question 4',
        answerText: 'Previous answer',
        createdAt: 790,
      },
    ]);
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify: vi.fn(),
    });

    service.recordCompletedAnswerSnapshot({
      status: 'stopped',
      generation: 1,
      question: 'Question 4',
      cardId: 'card-4',
      answer: {
        summary: '',
        keyPoints: [],
        explanation: '',
        reasoning: 'Only reasoning',
      },
      stream: {
        phase: 'cancelled_partial',
        partialAnswer: {
          summary: '',
          keyPoints: [],
          explanation: '',
          reasoning: 'Only reasoning',
          fieldStatus: {
            summary: 'done',
            keyPoints: 'done',
            explanation: 'done',
            reasoning: 'done',
          },
        },
        deltaCount: 0,
      },
      performance: { totalDurationMs: 0, streamDeltaCount: 0, streamFallbackOccurred: false },
    });
    await Promise.resolve();

    expect(sessionCardSource.getById('card-4')).toMatchObject({
      cardId: 'card-4',
      answerText: 'Previous answer',
      answerStatus: 'partial',
    });
  });

  it('stores partial answer snapshot without persisting replay', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-replay-partial',
        questionText: 'Question replay partial',
        createdAt: 792,
      },
    ]);
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify: vi.fn(),
    });

    service.recordCompletedAnswerSnapshot({
      status: 'stopped',
      generation: 1,
      question: 'Question replay partial',
      cardId: 'card-replay-partial',
      answer: {
        summary: 'Partial summary',
        keyPoints: [],
        explanation: '',
      },
      stream: {
        phase: 'cancelled_partial',
        partialAnswer: {
          summary: 'Partial summary',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'done',
            keyPoints: 'done',
            explanation: 'done',
          },
        },
        deltaCount: 1,
      },
      performance: {
        totalDurationMs: 100,
        streamDeltaCount: 1,
        streamFallbackOccurred: false,
      },
    });
    await Promise.resolve();

  });

  it('persists reasoning-only completed answer into snapshot', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-5',
        questionText: 'Question 5',
        createdAt: 791,
      },
    ]);
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify: vi.fn(),
    });

    service.recordCompletedAnswerSnapshot({
      status: 'completed',
      generation: 1,
      question: 'Question 5',
      cardId: 'card-5',
      answer: {
        summary: '',
        keyPoints: [],
        explanation: '',
        reasoning: 'Reasoning only',
      },
      performance: {
        totalDurationMs: 1000,
        streamDeltaCount: 10,
        streamFallbackOccurred: false,
      },
    });
    await Promise.resolve();

    expect(sessionCardSource.getById('card-5')).toMatchObject({
      cardId: 'card-5',
      questionText: 'Question 5',
      reasoning: 'Reasoning only',
    });
  });

  it('clears stale finalTokenUsage on stopped state when actual usage is unavailable', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-6',
        questionText: 'Question 6',
        answerText: 'Old answer',
        finalTokenUsage: { input: 1, output: 1 },
        createdAt: 792,
      },
    ]);
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify: vi.fn(),
    });

    service.recordCompletedAnswerSnapshot({
      status: 'stopped',
      generation: 1,
      question: 'Question 6',
      cardId: 'card-6',
      answer: {
        summary: 'Partial answer',
        keyPoints: [],
        explanation: '',
      },
      stream: {
        phase: 'cancelled_partial',
        partialAnswer: {
          summary: 'Partial answer',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'done',
            keyPoints: 'done',
            explanation: 'done',
          },
        },
        deltaCount: 2,
      },
      performance: {
        totalDurationMs: 560,
        streamDeltaCount: 2,
        streamFallbackOccurred: false,
      },
    });
    await Promise.resolve();

    const snapshot = sessionCardSource.getById('card-6');
    expect(snapshot).toMatchObject({
      cardId: 'card-6',
      performance: {
        totalDurationMs: 560,
        streamDeltaCount: 2,
        streamFallbackOccurred: false,
      },
    });
    expect(snapshot?.finalTokenUsage).toBeUndefined();
  });

  it('keeps finalTokenUsage on stopped state when answer usage is available', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-7',
        questionText: 'Question 7',
        answerText: 'Old answer',
        createdAt: 793,
      },
    ]);
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify: vi.fn(),
    });

    service.recordCompletedAnswerSnapshot({
      status: 'stopped',
      generation: 1,
      question: 'Question 7',
      cardId: 'card-7',
      answer: {
        summary: 'Partial answer',
        keyPoints: [],
        explanation: '',
        usage: {
          unit: 'token',
          quantity: 77,
          inputQuantity: 50,
          outputQuantity: 27,
        },
      },
      stream: {
        phase: 'cancelled_partial',
        partialAnswer: {
          summary: 'Partial answer',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'done',
            keyPoints: 'done',
            explanation: 'done',
          },
        },
        deltaCount: 2,
      },
      performance: {
        totalDurationMs: 560,
        streamDeltaCount: 2,
        streamFallbackOccurred: false,
      },
    });
    await Promise.resolve();

    expect(sessionCardSource.getById('card-7')).toMatchObject({
      cardId: 'card-7',
      finalTokenUsage: { input: 50, output: 27 },
    });
    const snapshot = sessionCardSource.getById('card-7');
    expect(snapshot?.finalTokenUsage).not.toHaveProperty('total');
  });

  it('preserves multimodal fields in finalTokenUsage when answer has imageInputTokens', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-multi-1',
        questionText: 'Multimodal question',
        createdAt: 800,
      },
    ]);
    const notify = vi.fn();
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify,
    });

    service.recordCompletedAnswerSnapshot({
      status: 'completed',
      generation: 1,
      question: 'Multimodal question',
      cardId: 'card-multi-1',
      answer: {
        summary: 'Answer',
        keyPoints: ['Point'],
        explanation: '',
        usage: {
          unit: 'token',
          quantity: 200,
          inputQuantity: 150,
          outputQuantity: 50,
          textInputTokens: 100,
          imageInputTokens: 50,
        },
      },
      performance: {
        totalDurationMs: 1000,
        streamDeltaCount: 10,
        streamFallbackOccurred: false,
      },
    });
    await Promise.resolve();

    const snapshot = sessionCardSource.getById('card-multi-1');
    expect(snapshot?.finalTokenUsage).toEqual({
      input: 150,
      output: 50,
      textInputTokens: 100,
      imageInputTokens: 50,
    });
  });

  it('persists model name in answerViewModel when present', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-model-1',
        questionText: 'Model question',
        createdAt: 810,
      },
    ]);
    const notify = vi.fn();
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify,
    });

    service.recordCompletedAnswerSnapshot({
      status: 'completed',
      generation: 1,
      question: 'Model question',
      cardId: 'card-model-1',
      answer: {
        summary: 'Answer',
        keyPoints: ['Point'],
        explanation: '',
        model: 'qwen-flash',
      },
      performance: {
        totalDurationMs: 500,
        streamDeltaCount: 5,
        streamFallbackOccurred: false,
      },
    });
    await Promise.resolve();

    const snapshot = sessionCardSource.getById('card-model-1');
    expect(snapshot?.model).toBe('qwen-flash');
  });

  it('preserves rawUsagePayload in answerViewModel usage for telemetry access', async () => {
    const sessionCardSource = new SessionInterviewCardSource([
      {
        cardId: 'card-multi-2',
        questionText: 'Telemetry question',
        createdAt: 801,
      },
    ]);
    const notify = vi.fn();
    const service = new InterviewAiSnapshotService({
      sessionCardSource,
      notify,
    });

    const rawPayload = {
      input_tokens: 150,
      output_tokens: 50,
      image_tokens: 50,
    };

    service.recordCompletedAnswerSnapshot({
      status: 'completed',
      generation: 1,
      question: 'Telemetry question',
      cardId: 'card-multi-2',
      answer: {
        summary: 'Answer',
        keyPoints: ['Point'],
        explanation: '',
        usage: {
          unit: 'token',
          quantity: 200,
          inputQuantity: 150,
          outputQuantity: 50,
          textInputTokens: 100,
          imageInputTokens: 50,
          rawUsagePayload: rawPayload,
        },
      },
      performance: {
        totalDurationMs: 1000,
        streamDeltaCount: 10,
        streamFallbackOccurred: false,
      },
    });
    await Promise.resolve();

  });
});
