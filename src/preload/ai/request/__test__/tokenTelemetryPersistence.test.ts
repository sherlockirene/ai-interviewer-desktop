// Red test: Verify token telemetry persistence after completion
// When extraction completes, telemetry should still be available

import { describe, expect, it, vi } from 'vitest';
import { createAiTokenTelemetryStore } from 'preload/ai/request/aiTokenTelemetryStore';

describe('Token telemetry persistence after completion', () => {
  it('should return last completed snapshot when filter has groupId', () => {
    const store = createAiTokenTelemetryStore();

    // Publish active update
    store.publish({
      requestKey: 'request-1',
      groupId: 'group-1',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 100,
        estimatedOutputTokens: 800,
        actualOutputTokens: 500,
        source: 'estimated',
      },
    });

    // Publish completed update
    store.publish({
      requestKey: 'request-1',
      groupId: 'group-1',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 100,
        estimatedOutputTokens: 800,
        actualOutputTokens: 750, // Final token count
        source: 'provider_usage',
      },
    });

    // Query with groupId
    const snapshot = store.getSnapshot({ groupId: 'group-1' });

    console.log('Test: Completed snapshot retrieval');
    console.log('  Expected actualOutputTokens: 750');
    console.log('  Actual actualOutputTokens:', snapshot?.actualOutputTokens);

    // This should return the completed snapshot
    expect(snapshot?.actualOutputTokens).toBe(750);
  });

  it('demonstrates the bug: useAiTokenTelemetryState returns null when filter is null', () => {
    // This simulates what happens in useInterviewContextSessionController
    // when activeResumeTelemetryGroupId is set to null after completion

    const store = createAiTokenTelemetryStore();
    const listener = vi.fn();

    // Subscribe with groupId (like during extraction)
    const unsubscribe = store.subscribe(listener, { groupId: 'extraction-group' });

    // Publish active
    store.publish({
      requestKey: 'extraction-1',
      groupId: 'extraction-group',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 917,
        estimatedOutputTokens: 800,
        actualOutputTokens: 100,
        source: 'estimated',
      },
    });

    // Publish completed
    store.publish({
      requestKey: 'extraction-1',
      groupId: 'extraction-group',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 917,
        estimatedOutputTokens: 800,
        actualOutputTokens: 650, // Final count
        source: 'provider_usage',
      },
    });

    // After completion, the UI clears activeResumeTelemetryGroupId to null
    // Then useAiTokenTelemetryState is called with null
    // This simulates: useAiTokenTelemetryState(null)

    // The current implementation returns null when filter is null
    // But it SHOULD return the last completed snapshot

    const nullFilterSnapshot = store.getSnapshot(undefined);
    console.log('Test: Filter null snapshot');
    console.log('  Expected: should return last completed snapshot (650)');
    console.log('  Actual actualOutputTokens:', nullFilterSnapshot?.actualOutputTokens);

    // This currently returns null but should return 650
    expect(nullFilterSnapshot?.actualOutputTokens).toBe(650);

    unsubscribe();
  });

  it('shows that completed snapshot is lost when groupId filter is removed', () => {
    const store = createAiTokenTelemetryStore();
    const listenerWithGroup = vi.fn();
    const listenerWithoutGroup = vi.fn();

    // Subscribe with groupId
    const unsubscribe1 = store.subscribe(listenerWithGroup, { groupId: 'test-group' });

    // Publish and complete
    store.publish({
      requestKey: 'req-1',
      groupId: 'test-group',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 100,
        estimatedOutputTokens: 800,
        actualOutputTokens: 100,
        source: 'estimated',
      },
    });

    store.publish({
      requestKey: 'req-1',
      groupId: 'test-group',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 100,
        estimatedOutputTokens: 800,
        actualOutputTokens: 500,
        source: 'provider_usage',
      },
    });

    // Subscribe WITHOUT groupId (like useAiTokenTelemetryState when filter becomes null)
    const unsubscribe2 = store.subscribe(listenerWithoutGroup, undefined);

    const lastCall = listenerWithoutGroup.mock.calls[listenerWithoutGroup.mock.calls.length - 1]?.[0];

    console.log('Test: Subscribe without groupId after completion');
    console.log('  Expected: should get last completed snapshot (500)');
    console.log('  Actual actualOutputTokens:', lastCall?.actualOutputTokens);

    // This should return the completed snapshot even without filter
    expect(lastCall?.actualOutputTokens).toBe(500);

    unsubscribe1();
    unsubscribe2();
  });
});
