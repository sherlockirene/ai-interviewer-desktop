// TDD Tests for unified stream telemetry processor
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStreamTelemetryProcessor } from '../aiStreamTelemetryProcessor';
import type { AiTokenTelemetryUpdate } from '../aiTokenTelemetryStore';

describe('aiStreamTelemetryProcessor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('publishes active telemetry on text-delta', () => {
    const updates: AiTokenTelemetryUpdate[] = [];
    const processor = createStreamTelemetryProcessor({
      requestKey: 'req-1',
      groupId: 'group-1',
      estimatedInputTokens: 100,
      estimatedOutputTokens: 200,
      onUpdate: update => updates.push(update),
    });

    processor.onTextDelta({ text: 'Hello world' });
    vi.advanceTimersByTime(200);

    expect(updates.length).toBe(1);
    expect(updates[0]).toMatchObject({
      requestKey: 'req-1',
      groupId: 'group-1',
      lifecycle: 'active',
    });
    expect(updates[0].snapshot?.actualOutputTokens).toBeGreaterThan(0);
  });

  it('accumulates text across multiple text-deltas', () => {
    const updates: AiTokenTelemetryUpdate[] = [];
    const processor = createStreamTelemetryProcessor({
      requestKey: 'req-1',
      groupId: 'group-1',
      estimatedInputTokens: 100,
      estimatedOutputTokens: 200,
      onUpdate: update => updates.push(update),
    });

    processor.onTextDelta({ text: 'First part' });
    vi.advanceTimersByTime(200);
    const firstTokens = updates[0]?.snapshot?.actualOutputTokens ?? 0;

    processor.onTextDelta({ text: ' Second part' });
    vi.advanceTimersByTime(200);
    const secondTokens = updates[1]?.snapshot?.actualOutputTokens ?? 0;

    expect(secondTokens).toBeGreaterThan(firstTokens);
  });

  it('handles reasoning in text-delta', () => {
    const updates: AiTokenTelemetryUpdate[] = [];
    const processor = createStreamTelemetryProcessor({
      requestKey: 'req-1',
      groupId: 'group-1',
      estimatedInputTokens: 100,
      estimatedOutputTokens: 200,
      onUpdate: update => updates.push(update),
    });

    processor.onTextDelta({ text: '', reasoning: 'Thinking...' });
    vi.advanceTimersByTime(200);

    expect(updates[0]?.snapshot?.actualOutputTokens).toBeGreaterThan(0);
  });

  it('accumulates reasoning and text together', () => {
    const updates: AiTokenTelemetryUpdate[] = [];
    const processor = createStreamTelemetryProcessor({
      requestKey: 'req-1',
      groupId: 'group-1',
      estimatedInputTokens: 100,
      estimatedOutputTokens: 200,
      onUpdate: update => updates.push(update),
    });

    // First: only reasoning
    processor.onTextDelta({ text: '', reasoning: 'Step 1: Analyze' });
    vi.advanceTimersByTime(200);
    const reasoningOnly = updates[0]?.snapshot?.actualOutputTokens ?? 0;

    // Second: add text
    processor.onTextDelta({ text: 'Answer content' });
    vi.advanceTimersByTime(200);
    const withText = updates[1]?.snapshot?.actualOutputTokens ?? 0;

    expect(withText).toBeGreaterThan(reasoningOnly);
  });

  it('publishes completed telemetry on complete', () => {
    const updates: AiTokenTelemetryUpdate[] = [];
    const processor = createStreamTelemetryProcessor({
      requestKey: 'req-1',
      groupId: 'group-1',
      estimatedInputTokens: 100,
      estimatedOutputTokens: 200,
      onUpdate: update => updates.push(update),
    });

    processor.onTextDelta({ text: 'Some content' });
    processor.onComplete({
      unit: 'token',
      quantity: 150,
      inputQuantity: 50,
      outputQuantity: 100,
    });

    const lastUpdate = updates[updates.length - 1];
    expect(lastUpdate).toMatchObject({
      requestKey: 'req-1',
      groupId: 'group-1',
      lifecycle: 'completed',
    });
    expect(lastUpdate.snapshot?.actualOutputTokens).toBe(100);
    expect(lastUpdate.snapshot?.source).toBe('provider_usage');
  });

  it('publishes discarded telemetry on discard', () => {
    const updates: AiTokenTelemetryUpdate[] = [];
    const processor = createStreamTelemetryProcessor({
      requestKey: 'req-1',
      groupId: 'group-1',
      estimatedInputTokens: 100,
      estimatedOutputTokens: 200,
      onUpdate: update => updates.push(update),
    });

    processor.onTextDelta({ text: 'Some content' });
    processor.onDiscard();

    const lastUpdate = updates[updates.length - 1];
    expect(lastUpdate).toMatchObject({
      requestKey: 'req-1',
      groupId: 'group-1',
      lifecycle: 'discarded',
      snapshot: null,
    });
  });

  it('provides current snapshot', () => {
    const processor = createStreamTelemetryProcessor({
      requestKey: 'req-1',
      groupId: 'group-1',
      estimatedInputTokens: 100,
      estimatedOutputTokens: 200,
      onUpdate: () => {},
    });

    processor.onTextDelta({ text: 'Hello world' });
    vi.advanceTimersByTime(200);
    const snapshot = processor.snapshot();

    expect(snapshot.actualOutputTokens).toBeGreaterThan(0);
    expect(snapshot.estimatedInputTokens).toBe(100);
  });
});
