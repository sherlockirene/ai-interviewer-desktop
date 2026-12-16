import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAiCapabilityCancellation } from '../aiCapabilityCancellation';

describe('createAiCapabilityCancellation', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('把外部取消信号转换为可竞速的 AbortError', async () => {
    const controller = new AbortController();
    const cancellation = createAiCapabilityCancellation({
      /** 中文：模拟业务层取消当前能力请求。 */
      signal: controller.signal,
    });
    const pending = cancellation.race(new Promise<never>(() => undefined));

    controller.abort();

    await expect(pending).rejects.toMatchObject({
      /** 中文：取消必须保持公共 AbortError 语义。 */
      name: 'AbortError',
    });
    cancellation.dispose();
  });

  it('为流式请求暴露首活动超时阶段并清理内部定时器', async () => {
    vi.useFakeTimers();
    const cancellation = createAiCapabilityCancellation({
      /** 中文：测试流式请求的首个有效活动等待窗口。 */
      timingPolicy: {
        mode: 'stream',
        firstActivityTimeoutMs: 10,
        idleTimeoutMs: 20,
      },
    });
    const pending = cancellation.race(new Promise<never>(() => undefined));
    const rejected = expect(pending).rejects.toMatchObject({
      /** 中文：公共超时仍需以 AbortError 交付。 */
      name: 'AbortError',
      /** 中文：错误必须标记首活动阶段，而不是泛化总超时。 */
      timeoutPhase: 'first_token',
    });

    await vi.advanceTimersByTimeAsync(10);
    await rejected;
    expect(cancellation.timedOut()).toBe(true);
    expect(cancellation.timeoutPhase()).toBe('first_token');
    cancellation.dispose();
  });
});
