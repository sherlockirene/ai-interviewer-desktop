import { describe, expect, it, vi } from 'vitest';
import { createAiCapabilityExecutionScope as sharedScope } from 'shared/ai/aiCapabilityExecutionScope';
import { createAiCapabilityExecutionScope } from '../aiCapabilityExecutionScope';

type TestContext = {
  /** 中文：测试用的业务执行身份。 */
  requestId: string;
  /** 中文：测试用的并发隔离作用域。 */
  scopeKey: string;
};

describe('createAiCapabilityExecutionScope', () => {
  it('公开同一个无进程依赖的共享作用域供 Renderer 复用', async () => {
    expect(sharedScope).toBe(
      createAiCapabilityExecutionScope
    );
  });
  it('注入冻结上下文并在取消时中止正在执行的操作', async () => {
    const context: TestContext = { requestId: 'request-1', scopeKey: 'scope-1' };
    let operationSignal: AbortSignal | undefined;
    const executeOperation = vi.fn(
      (_operation: string, _context: Readonly<TestContext>, signal: AbortSignal) =>
        new Promise<string>((_, reject) => {
          operationSignal = signal;
          signal.addEventListener(
            'abort',
            () => reject(new DOMException('cancelled', 'AbortError')),
            { once: true }
          );
        })
    );
    const scope = createAiCapabilityExecutionScope({
      context,
      executeOperation,
    });

    const pending = scope.execute('audio');
    await vi.waitFor(() => {
      expect(executeOperation).toHaveBeenCalledOnce();
    });
    await scope.cancel();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(operationSignal?.aborted).toBe(true);
    expect(scope.isActive()).toBe(false);
    expect(Object.isFrozen(scope.context)).toBe(true);
  });

  it('关闭后拒绝新操作并丢弃迟到事件，不产生伪造终态', async () => {
    const onEvent = vi.fn();
    const scope = createAiCapabilityExecutionScope({
      context: { requestId: 'request-2', scopeKey: 'scope-2' },
      onEvent,
    });

    expect(scope.publish('before-close')).toBe(true);
    scope.close();

    expect(scope.publish('after-close')).toBe(false);
    await expect(scope.run(() => 'never-run')).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(onEvent).toHaveBeenCalledOnce();
    expect(onEvent).toHaveBeenCalledWith(
      'before-close',
      expect.objectContaining({ requestId: 'request-2' })
    );
  });

  it('取消回调只执行一次，并保留事件投影责任在作用域外', async () => {
    const onCancel = vi.fn().mockResolvedValue(undefined);
    const projectEvent = vi.fn((event: { text: string }) => ({
      text: event.text.toUpperCase(),
    }));
    const onEvent = vi.fn();
    const scope = createAiCapabilityExecutionScope({
      context: { requestId: 'request-3', scopeKey: 'scope-3' },
      onCancel,
      projectEvent,
      onEvent,
    });

    expect(scope.publish({ text: 'partial' })).toBe(true);
    await Promise.all([scope.cancel(), scope.cancel()]);

    expect(projectEvent).toHaveBeenCalledWith({ text: 'partial' });
    expect(onEvent).toHaveBeenCalledWith(
      { text: 'PARTIAL' },
      expect.objectContaining({ requestId: 'request-3' })
    );
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
