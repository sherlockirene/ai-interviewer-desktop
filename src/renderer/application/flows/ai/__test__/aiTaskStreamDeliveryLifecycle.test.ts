import { describe, expect, it, vi } from 'vitest';

import { createAiTaskStreamDeliveryLifecycle } from '../aiTaskStreamDeliveryLifecycle';

describe('AI 流式交付生命周期', () => {
  it('并发收到重复终态时只执行一次交付，并在交付完成后结算 completion', async () => {
    const lifecycle = createAiTaskStreamDeliveryLifecycle<string>();
    let releaseDelivery: (() => void) | undefined;
    const deliver = vi.fn(
      () =>
        new Promise<string>(resolve => {
          releaseDelivery = () => resolve('业务已保存');
        })
    );

    const firstTerminal = lifecycle.deliverTerminal(deliver);
    const duplicateTerminal = lifecycle.deliverTerminal(deliver);

    expect(deliver).toHaveBeenCalledOnce();
    releaseDelivery?.();
    await Promise.all([firstTerminal, duplicateTerminal]);
    await expect(lifecycle.completion).resolves.toBe('业务已保存');
  });

  it('交付回调失败时拒绝 completion，且后续终态不会重试交付', async () => {
    const lifecycle = createAiTaskStreamDeliveryLifecycle<string>();
    const deliveryError = new Error('业务提交失败');
    const deliver = vi.fn(() => Promise.reject(deliveryError));

    await lifecycle.deliverTerminal(deliver);
    await expect(lifecycle.completion).rejects.toBe(deliveryError);

    await lifecycle.deliverTerminal(deliver);
    expect(deliver).toHaveBeenCalledOnce();
  });

  it('允许 discarded 等无业务值终态正常完成', async () => {
    const lifecycle = createAiTaskStreamDeliveryLifecycle<string>();

    await lifecycle.deliverTerminal(() => undefined);

    await expect(lifecycle.completion).resolves.toBeUndefined();
  });
});
