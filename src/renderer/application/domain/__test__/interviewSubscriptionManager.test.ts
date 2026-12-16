// Tests for subscription registration and notification behavior.
import { describe, expect, it, vi } from 'vitest';
import type { InterviewViewState } from '../../types/InterviewApplicationTypes';
import { createInterviewSubscriptionManager } from '../subscription/interviewSubscriptionManager';

const createViewState = (): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle', questionDisplayMode: 'raw' },
  ai: { status: 'idle' },
});

describe('createInterviewSubscriptionManager', () => {
  it('subscribes, notifies, and unsubscribes listeners', () => {
    const viewState = createViewState();
    const getViewState = vi.fn(() => viewState);
    const manager = createInterviewSubscriptionManager(getViewState);

    const listener = vi.fn();
    const unsubscribe = manager.subscribe(listener);

    expect(listener).toHaveBeenCalledWith(viewState);

    listener.mockClear();
    manager.notify();
    expect(listener).toHaveBeenCalledWith(viewState);

    unsubscribe();
    listener.mockClear();
    manager.notify();
    expect(listener).not.toHaveBeenCalled();
  });

  it('只在派生快照引用变化时通知低频订阅者', () => {
    // 中文：派生快照代表主屏边界已经稳定投影后的对象。
    let snapshot = { value: 1 };
    const manager = createInterviewSubscriptionManager(createViewState);
    const listener = vi.fn();

    manager.subscribeSnapshot(
      () => snapshot,
      listener
    );
    listener.mockClear();

    manager.notify();
    expect(listener).not.toHaveBeenCalled();

    snapshot = { value: 2 };
    manager.notify();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(snapshot);
  });
});
