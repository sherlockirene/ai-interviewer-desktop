// Unit tests for structured stream delta extraction from partial JSON text.
import { describe, expect, it } from 'vitest';

import {
  buildStructuredStreamDelta,
  createInitialStructuredStreamSnapshot,
} from '../../../taskSpecs/stream/structuredAnswerDeltaAssembler';

describe('structuredAnswerDeltaAssembler', () => {
  it('extracts summary as streaming before JSON is complete', () => {
    const initial = createInitialStructuredStreamSnapshot();
    const result = buildStructuredStreamDelta(
      '{"summary":"Hello world',
      initial
    );
    expect(result).not.toBeNull();
    expect(result?.delta).toMatchObject({
      summary: 'Hello world',
      fieldStatus: { summary: 'streaming' },
    });
  });

  it('extracts key points incrementally from partial array text', () => {
    const initial = createInitialStructuredStreamSnapshot();
    const withSummary =
      buildStructuredStreamDelta('{"summary":"S","keyPoints":[', initial)?.next ??
      initial;
    const result = buildStructuredStreamDelta(
      '{"summary":"S","keyPoints":["A","B"',
      withSummary
    );
    expect(result).not.toBeNull();
    expect(result?.delta).toMatchObject({
      keyPoints: ['A', 'B'],
      fieldStatus: { keyPoints: 'streaming' },
    });
  });

  it('marks all fields done after full json parse succeeds', () => {
    const initial = createInitialStructuredStreamSnapshot();
    const result = buildStructuredStreamDelta(
      '{"summary":"S","keyPoints":["A"],"explanation":"E"}',
      initial
    );
    expect(result).not.toBeNull();
    expect(result?.delta).toMatchObject({
      summary: 'S',
      keyPoints: ['A'],
      explanation: 'E',
      fieldStatus: {
        summary: 'done',
        keyPoints: 'done',
        explanation: 'done',
      },
    });
  });

  it('returns null when no structured fields change', () => {
    const initial = createInitialStructuredStreamSnapshot();
    const first = buildStructuredStreamDelta(
      '{"summary":"S","keyPoints":["A"],"explanation":"E"}',
      initial
    );
    expect(first).not.toBeNull();
    const second = buildStructuredStreamDelta(
      '{"summary":"S","keyPoints":["A"],"explanation":"E"}',
      first?.next ?? initial
    );
    expect(second).toBeNull();
  });

  it('does not misread quoted field names from explanation body', () => {
    const initial = createInitialStructuredStreamSnapshot();
    const result = buildStructuredStreamDelta(
      '{"summary":"Stable","keyPoints":["A"],"explanation":"In logs we saw \\"summary\\":\\"fake\\" text"}',
      initial
    );
    expect(result).not.toBeNull();
    expect(result?.delta).toMatchObject({
      summary: 'Stable',
      keyPoints: ['A'],
      explanation: 'In logs we saw "summary":"fake" text',
      fieldStatus: {
        summary: 'done',
        keyPoints: 'done',
        explanation: 'done',
      },
    });
  });

  it('supports out-of-order fields during streaming', () => {
    const initial = createInitialStructuredStreamSnapshot();
    const result = buildStructuredStreamDelta(
      '{"explanation":"E","summary":"S","keyPoints":["K1"',
      initial
    );
    expect(result).not.toBeNull();
    expect(result?.delta).toMatchObject({
      summary: 'S',
      explanation: 'E',
      keyPoints: ['K1'],
      fieldStatus: {
        summary: 'done',
        explanation: 'done',
        keyPoints: 'streaming',
      },
    });
  });

  it('passes through reasoning field when provided', () => {
    const initial = createInitialStructuredStreamSnapshot();
    const result = buildStructuredStreamDelta(
      '{"summary":"S","keyPoints":["A"],"explanation":"E"}',
      initial,
      'This is the reasoning process.'
    );
    expect(result).not.toBeNull();
    expect(result?.delta).toMatchObject({
      summary: 'S',
      keyPoints: ['A'],
      explanation: 'E',
      reasoning: 'This is the reasoning process.',
    });
  });

  it('updates reasoning independently without content change', () => {
    const initial = createInitialStructuredStreamSnapshot();
    // First delta with reasoning only
    const first = buildStructuredStreamDelta(
      '',
      initial,
      'Step 1: Analyze the problem.'
    );
    expect(first).not.toBeNull();
    expect(first?.delta).toMatchObject({
      reasoning: 'Step 1: Analyze the problem.',
    });

    // Second delta adds more reasoning
    const second = buildStructuredStreamDelta(
      '',
      first?.next ?? initial,
      'Step 1: Analyze the problem. Step 2: Consider solutions.'
    );
    expect(second).not.toBeNull();
    expect(second?.delta).toMatchObject({
      reasoning: 'Step 1: Analyze the problem. Step 2: Consider solutions.',
    });
  });

  it('handles partial content streaming with separate reasoning', () => {
    const initial = createInitialStructuredStreamSnapshot();
    // Reasoning arrives first
    const withReasoning =
      buildStructuredStreamDelta(
        '',
        initial,
        'Thinking about rate limiting...'
      )?.next ?? initial;

    // Then summary starts streaming
    const result = buildStructuredStreamDelta(
      '{"summary":"Use token',
      withReasoning,
      'Thinking about rate limiting...'
    );
    expect(result).not.toBeNull();
    // Reasoning is not included in delta if it hasn't changed from previous
    expect(result?.delta).toMatchObject({
      summary: 'Use token',
      fieldStatus: { summary: 'streaming' },
    });
    expect(result?.delta.reasoning).toBeUndefined();
  });

  it('marks reasoning done when content is complete', () => {
    const initial = createInitialStructuredStreamSnapshot();
    const result = buildStructuredStreamDelta(
      '{"summary":"S","keyPoints":["A"],"explanation":"E"}',
      initial,
      'Complete reasoning text.'
    );
    expect(result).not.toBeNull();
    expect(result?.delta.reasoning).toBe('Complete reasoning text.');
    expect(result?.delta.fieldStatus).toEqual({
      summary: 'done',
      keyPoints: 'done',
      explanation: 'done',
    });
  });
});
