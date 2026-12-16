// Unit tests for NotificationCenter queueing, dedupe, and ttl behavior.
import { describe, expect, it, vi } from 'vitest';
import { NotificationCenter } from '../core/NotificationCenter';

describe('NotificationCenter', () => {
  it('orders messages by level priority', () => {
    const center = new NotificationCenter();
    center.notify({
      level: 'info',
      code: 'info_code',
      message: 'info',
    });
    center.notify({
      level: 'warning',
      code: 'warning_code',
      message: 'warning',
      ttlMs: null,
    });
    center.notify({
      level: 'error',
      code: 'error_code',
      message: 'error',
      ttlMs: null,
    });

    const messages = center.getState().messages;

    expect(messages.map(item => item.code)).toEqual([
      'error_code',
      'warning_code',
      'info_code',
    ]);
  });

  it('dedupes notifications by dedupeKey and refreshes message payload', () => {
    const center = new NotificationCenter();
    center.notify({
      level: 'warning',
      code: 'rate_limited',
      message: 'first',
      dedupeKey: 'shared:rate_limited',
      ttlMs: 1_000,
    });
    center.notify({
      level: 'warning',
      code: 'rate_limited',
      message: 'second',
      dedupeKey: 'shared:rate_limited',
      ttlMs: 2_000,
    });

    const messages = center.getState().messages;

    expect(messages).toHaveLength(1);
    expect(messages[0].message).toBe('second');
    expect(messages[0].ttlMs).toBe(2_000);
  });

  it('保留能力设置导航使用的安全上下文', () => {
    const center = new NotificationCenter();
    const message = center.notify({
      level: 'warning',
      code: 'provider_not_configured',
      message: 'Check the selected capability.',
      capabilityContext: {
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-streaming',
        source: 'byok',
        normalizedReason: 'credential_invalid',
      },
      ttlMs: null,
    });

    expect(center.getState().messages[0]?.capabilityContext).toEqual(
      message.capabilityContext
    );
    expect(message.capabilityContext).not.toHaveProperty('credentialId');
  });

  it('removes ttl messages after expiry', () => {
    vi.useFakeTimers();
    const center = new NotificationCenter();
    const message = center.notify({
      level: 'info',
      code: 'ephemeral',
      message: 'temporary',
      ttlMs: 100,
    });
    center.setVisibleMessages([message.id]);

    expect(center.getState().messages).toHaveLength(1);

    vi.advanceTimersByTime(101);

    expect(center.getState().messages).toHaveLength(0);
    vi.useRealTimers();
  });

  it('emits state updates to subscribers', () => {
    const center = new NotificationCenter();
    const listener = vi.fn();

    center.subscribe(listener);
    center.notify({
      level: 'warning',
      code: 'warning',
      message: 'warning',
      ttlMs: null,
    });

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener.mock.calls[1]?.[0].messages).toHaveLength(1);
  });

  it('dismisses notifications by dedupe key', () => {
    const center = new NotificationCenter();
    center.notify({
      level: 'warning',
      code: 'usage_reconcile_pending',
      message: 'pending',
      dedupeKey: 'ai:usage_reconcile_pending',
      ttlMs: null,
    });

    center.dismissByDedupeKey('ai:usage_reconcile_pending');

    expect(center.getState().messages).toHaveLength(0);
  });

  it('pauses and resumes ttl countdown for hover scenarios', () => {
    vi.useFakeTimers();
    const center = new NotificationCenter();
    const message = center.notify({
      level: 'info',
      code: 'hover_message',
      message: 'hover',
      ttlMs: 100,
    });
    center.setVisibleMessages([message.id]);

    vi.advanceTimersByTime(60);
    center.pauseAutoDismiss(message.id);
    vi.advanceTimersByTime(1000);
    expect(center.getState().messages).toHaveLength(1);

    center.resumeAutoDismiss(message.id);
    vi.advanceTimersByTime(41);
    expect(center.getState().messages).toHaveLength(0);
    vi.useRealTimers();
  });
});
