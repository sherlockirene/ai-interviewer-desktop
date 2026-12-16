import { describe, expect, it, vi } from 'vitest';
import { createAutomaticQuestionSession } from '../automaticQuestionSession';

describe('自动提问会话', () => {
  it('音频活动停止更新时不能把旧静音当作完整问题', async () => {
    vi.useFakeTimers();
    try {
      let onSpeech: ((speech: boolean) => void) | undefined;
      const submit = vi.fn().mockResolvedValue(true);
      const session = createAutomaticQuestionSession({
        silenceMs: 2000, submit,
        subscribe: listener => { onSpeech = listener; return () => undefined; },
        now: () => Date.now(),
      });
      session.start();
      onSpeech?.(true);
      onSpeech?.(false);
      await vi.advanceTimersByTimeAsync(3000);
      expect(submit).not.toHaveBeenCalled();
      session.stop();
    } finally { vi.useRealTimers(); }
  });
  it('监听活动并在静音后调用同一个提交入口；停止后不再触发', async () => {
    vi.useFakeTimers();
    try {
      let onSpeech: ((speech: boolean) => void) | undefined;
      const submit = vi.fn().mockResolvedValue(true);
      const unsubscribe = vi.fn();
      const session = createAutomaticQuestionSession({
        silenceMs: 2000, submit,
        subscribe: listener => { onSpeech = listener; return unsubscribe; },
        now: () => Date.now(),
      });
      session.start();
      onSpeech?.(true);
      await vi.advanceTimersByTimeAsync(100);
      onSpeech?.(false);
      for (let i = 0; i < 5; i += 1) {
        await vi.advanceTimersByTimeAsync(500);
        onSpeech?.(false);
      }
      expect(submit).toHaveBeenCalledTimes(1);
      session.stop();
      expect(unsubscribe).toHaveBeenCalledOnce();
      onSpeech?.(true);
      await vi.advanceTimersByTimeAsync(3000);
      expect(submit).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
