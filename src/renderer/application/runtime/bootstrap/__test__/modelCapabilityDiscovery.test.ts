// 中文：后台能力补查生命周期，不访问真实网络或凭据。
import { describe, expect, it, vi } from 'vitest';
import { createModelCapabilityDiscovery, type ModelCapabilityTarget } from '../modelCapabilityDiscovery';

const target = (modelId = 'a', baseUrl = 'http://one'): ModelCapabilityTarget => ({
  providerId: 'ollama', source: 'byok', modelId, baseUrl,
  credentialId: 'key', secretsProfileId: 'profile',
});
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
};

describe('模型能力后台补查', () => {
  it('手动重试可替代在途旧请求，旧结果不能覆盖新快照', async () => {
    const old = deferred<{ inputModalities: ['text', 'image'] }>();
    const apply = vi.fn();
    const runtime = createModelCapabilityDiscovery({ getTarget: () => target(), getCapability: () => undefined,
      discover: vi.fn().mockReturnValueOnce(old.promise).mockResolvedValue({ inputModalities: ['text'] }), apply, invalidate: vi.fn(), onState: vi.fn() });
    const first = runtime.refresh();
    const second = runtime.refresh(true);
    old.resolve({ inputModalities: ['text', 'image'] });
    await Promise.all([first, second]);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith(target(), { inputModalities: ['text'] });
  });

  it('查询超时结束 loading，不写入不存在的能力结论', async () => {
    vi.useFakeTimers();
    const apply = vi.fn();
    const onState = vi.fn();
    const runtime = createModelCapabilityDiscovery({ getTarget: () => target(), getCapability: () => undefined,
      discover: () => new Promise(() => {}), apply, invalidate: vi.fn(), onState, timeoutMs: 50 });
    try {
      const pending = runtime.refresh();
      await vi.advanceTimersByTimeAsync(51);
      await pending;
      expect(onState.mock.calls.at(-1)?.[0].status).toBe('error');
      expect(apply).not.toHaveBeenCalled();
    } finally { runtime.dispose(); vi.useRealTimers(); }
  });
  it('缺失快照补查并去重；未知结果不因反复刷新而重复联网', async () => {
    const result = deferred<undefined>();
    const discover = vi.fn(() => result.promise);
    const apply = vi.fn();
    const runtime = createModelCapabilityDiscovery({ getTarget: () => target(), getCapability: () => undefined, discover, apply, invalidate: vi.fn(), onState: vi.fn() });
    const first = runtime.refresh();
    const second = runtime.refresh();
    expect(discover).toHaveBeenCalledTimes(1);
    result.resolve(undefined);
    await Promise.all([first, second]);
    await runtime.refresh();
    expect(discover).toHaveBeenCalledTimes(1);
    expect(apply).not.toHaveBeenCalled();
    await runtime.refresh(true);
    expect(discover).toHaveBeenCalledTimes(2);
  });

  it('地址变化使旧缓存失效，旧返回值不得写回新地址', async () => {
    let selected = target();
    const old = deferred<{ inputModalities: ['text', 'image'] }>();
    const apply = vi.fn();
    const invalidate = vi.fn();
    const runtime = createModelCapabilityDiscovery({ getTarget: () => selected, getCapability: () => undefined,
      discover: vi.fn().mockReturnValueOnce(old.promise).mockResolvedValue({ inputModalities: ['text'] }), apply, invalidate, onState: vi.fn() });
    const first = runtime.refresh();
    selected = target('a', 'http://two');
    await runtime.refresh();
    old.resolve({ inputModalities: ['text', 'image'] });
    await first;
    expect(invalidate).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith(selected, { inputModalities: ['text'] });
  });

  it('失败保留快照且可手动重试；已知能力默认不联网', async () => {
    const onState = vi.fn();
    const apply = vi.fn();
    const discover = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ inputModalities: ['text'] });
    const runtime = createModelCapabilityDiscovery({ getTarget: () => target(), getCapability: () => ({ inputModalities: ['text'], reasoning: { supported: false } }), discover, apply, invalidate: vi.fn(), onState });
    await runtime.refresh();
    expect(discover).not.toHaveBeenCalled();
    await runtime.refresh(true);
    expect(onState.mock.calls.at(-1)?.[0]).toMatchObject({ status: 'error' });
    expect(apply).not.toHaveBeenCalled();
    await runtime.refresh(true);
    expect(apply).toHaveBeenCalledOnce();
  });

  it('快速换模型及释放后不接受迟到结果', async () => {
    let selected = target();
    const pending = deferred<{ inputModalities: ['text', 'image'] }>();
    const apply = vi.fn();
    const runtime = createModelCapabilityDiscovery({ getTarget: () => selected, getCapability: () => undefined, discover: () => pending.promise, apply, invalidate: vi.fn(), onState: vi.fn() });
    const first = runtime.refresh();
    selected = target('b');
    pending.resolve({ inputModalities: ['text', 'image'] });
    await first;
    expect(apply).not.toHaveBeenCalled();
    runtime.dispose();
    await runtime.refresh(true);
    expect(apply).not.toHaveBeenCalled();
  });
});
