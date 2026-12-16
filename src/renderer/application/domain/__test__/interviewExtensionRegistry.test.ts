// Tests for extension registry lifecycle and execution.
import { describe, expect, it, vi } from 'vitest';
import type { ExtensionContext } from '../../types/InterviewExtensionTypes';
import {
  InterviewExtensionRegistry,
  createDefaultExtensionRegistry,
} from '../extensions/interviewExtensionRegistry';

const createContext = (): ExtensionContext => ({
  getViewState: () => ({
    status: 'idle',
    stt: { status: 'idle', questionDisplayMode: 'raw' },
    ai: { status: 'idle' },
  }),
});

describe('InterviewExtensionRegistry', () => {
  it('registers and unregisters capabilities', () => {
    const registry = new InterviewExtensionRegistry();
    const capability = { id: 'mock', displayName: 'Mock' };

    expect(registry.register(capability)).toBe(true);
    expect(registry.register(capability)).toBe(false);
    expect(registry.unregister('mock')).toBe(true);
    expect(registry.unregister('missing')).toBe(false);
  });

  it('initializes and disposes capabilities', async () => {
    const registry = new InterviewExtensionRegistry();
    const initialize = vi.fn();
    const dispose = vi.fn();
    registry.register({
      id: 'mock',
      displayName: 'Mock',
      initialize,
      dispose,
    });

    await registry.initializeAll(createContext());
    await registry.disposeAll();

    expect(initialize).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('executes capabilities and returns results', async () => {
    const registry = new InterviewExtensionRegistry();
    registry.register({
      id: 'mock',
      displayName: 'Mock',
      execute: vi.fn(async () => 'done'),
    });

    const result = await registry.execute(
      'mock',
      { intent: 'test' },
      createContext()
    );

    expect(result).toEqual({ status: 'ok', value: 'done' });
  });

  it('returns error for missing or failing capabilities', async () => {
    const registry = new InterviewExtensionRegistry();
    registry.register({
      id: 'mock',
      displayName: 'Mock',
      execute: vi.fn(() => {
        throw new Error('boom');
      }),
    });

    const missing = await registry.execute(
      'missing',
      { intent: 'test' },
      createContext()
    );
    const failed = await registry.execute(
      'mock',
      { intent: 'test' },
      createContext()
    );

    expect(missing).toEqual({ status: 'error', error: 'not_found' });
    expect(failed).toEqual({
      status: 'error',
      error: 'execution_failed',
    });
  });

  it('seeds default extensions and executes snapshot export', async () => {
    const registry = createDefaultExtensionRegistry();
    const context: ExtensionContext = {
      getViewState: () => ({
        status: 'generated',
        stt: { status: 'idle', questionDisplayMode: 'raw' },
        ai: {
          status: 'completed',
          generation: 1,
          question: 'What is idempotency?',
          answer: {
            summary: 'Repeating the operation yields the same outcome.',
            keyPoints: ['Safe retries', 'Consistent state'],
            explanation: 'Multiple identical requests have no extra effect.',
          },
          performance: {
            totalDurationMs: 1000,
            streamDeltaCount: 10,
            streamFallbackOccurred: false,
          },
        },
      }),
    };

    const result = await registry.execute(
      'answer_snapshot_markdown',
      { intent: 'ANSWER_SNAPSHOT_EXPORT' },
      context
    );

    expect(result.status).toBe('ok');
  });
});
