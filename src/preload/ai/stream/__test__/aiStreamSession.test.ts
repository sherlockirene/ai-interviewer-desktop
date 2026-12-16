import { describe, expect, it, vi } from 'vitest';

import { createAiTaskStreamSession } from '../aiStreamSession';

describe('createAiTaskStreamSession', () => {
  it('emits transport text and a final result through one session', async () => {
    const events: unknown[] = [];
    const generate = vi.fn(async (_input, onStreamEvent) => {
      onStreamEvent({ type: 'text-delta', delta: { text: 'partial' } });
      return { rawText: '{"ok":true}' };
    });

    createAiTaskStreamSession({
      input: 'question',
      onEvent: event => events.push(event),
      generate,
      cancel: vi.fn(),
      normalizeError: error => ({
        code: 'unknown',
        message: error instanceof Error ? error.message : String(error),
      }),
    });

    await vi.waitFor(() => expect(events).toHaveLength(2));
    expect(events[0]).toEqual({
      type: 'text-delta',
      delta: { text: 'partial' },
    });
    expect(events[1]).toEqual({
      type: 'done',
      result: { rawText: '{"ok":true}' },
    });
    expect(generate).toHaveBeenCalledOnce();
  });

  it('cancels by the input scope and suppresses later events', async () => {
    const cancel = vi.fn();
    let resolveGenerate: ((result: { rawText: string }) => void) | undefined;
    const generate = vi.fn(
      () =>
        new Promise<{ rawText: string }>(resolve => {
          resolveGenerate = resolve;
        })
    );
    const onEvent = vi.fn();

    const session = createAiTaskStreamSession({
      input: { question: 'question', requestMeta: { scopeKey: 'scope-1' } },
      onEvent,
      generate,
      cancel,
      normalizeError: () => ({ code: 'unknown' }),
    });

    session.cancel();
    resolveGenerate?.({ rawText: 'late' });
    await Promise.resolve();

    expect(cancel).toHaveBeenCalledWith('user_interrupt', {
      scopeKey: 'scope-1',
    });
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('does not emit a second terminal event when the cancelled request settles later', async () => {
    let rejectGenerate: ((error: Error) => void) | undefined;
    const onEvent = vi.fn();
    const session = createAiTaskStreamSession({
      input: 'question',
      onEvent,
      generate: vi.fn(
        () =>
          new Promise<{ rawText: string }>((_resolve, reject) => {
            rejectGenerate = reject;
          })
      ),
      cancel: vi.fn(),
      normalizeError: () => ({ code: 'unknown', message: 'late failure' }),
    });

    session.cancel();
    rejectGenerate?.(new Error('late failure'));
    await Promise.resolve();

    expect(onEvent).not.toHaveBeenCalled();
  });
});
