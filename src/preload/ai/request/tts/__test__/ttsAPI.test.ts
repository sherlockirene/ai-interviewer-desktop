/** 中文：桥接只接受序列化请求，并以请求键取消底层工作。 */
import { describe, expect, it, vi } from 'vitest';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('electron', () => ({ ipcRenderer: { invoke } }));

describe('TTS bridge lifecycle', () => {
  it('dispatches readiness to the exact registered service without authentication', async () => {
    const { createTtsAPI } = await import('../../../../tts/ttsAPI');
    const first = { getLocalStatus: vi.fn(async () => ({ ready: true, resourceVersion: 'v1' })) };
    const second = { getLocalStatus: vi.fn(async () => ({ ready: false, resourceVersion: 'v2' })) };
    const resolve = vi.fn((query: { providerId: string }) => query.providerId === 'first' ? first : second);
    const api = createTtsAPI({ registry: { resolve } } as never);
    expect(await api.getLocalStatus({ providerId: 'first', serviceId: 'one' })).toEqual({ ready: true, resourceVersion: 'v1' });
    expect(await api.getLocalStatus({ providerId: 'second', serviceId: 'two' })).toEqual({ ready: false, resourceVersion: 'v2' });
    expect(await api.getLocalStatus()).toMatchObject({ ready: false });
    expect(first.getLocalStatus).toHaveBeenCalledTimes(1);
    expect(second.getLocalStatus).toHaveBeenCalledTimes(1);
  });
  it('cancels only its request and releases completed handles', async () => {
    const module = await import('../../../../tts/ttsAPI').catch(() => null);
    expect(module).not.toBeNull();
    let cancelled = false;
    const execute = vi.fn(
      (_request: unknown, signal: AbortSignal) =>
        new Promise<never>((_resolve, reject) =>
          signal.addEventListener('abort', () => {
            cancelled = true;
            reject(new Error('cancelled'));
          })
        )
    );
    const api = module!.createTtsRequestAPI(execute);
    const task = api.synthesize({ requestKey: 'r' } as never).catch(() => null);
    api.cancel('other');
    expect(cancelled).toBe(false);
    api.cancel('r');
    await task;
    expect(cancelled).toBe(true);
    expect(api.cancel('r')).toBe(false);
  });
});

it('失效预取只请求取消 Local 排队工作，不中断云端或正在运行的请求', async () => {
  const {createTtsRequestAPI} = await import('../../../../tts/ttsAPI');
  const signals: AbortSignal[] = [];
  const completions: (() => void)[] = [];
  const cancelQueued = vi.fn(async () => false);
  const api = createTtsRequestAPI((_request, signal) => {
    signals.push(signal);
    return new Promise(resolve => completions.push(() => resolve({bytes: new ArrayBuffer(44), mimeType: 'audio/wav'})));
  }, cancelQueued);
  const local = api.synthesize({requestKey: 'local', route: {source: 'local'}} as never);
  const server = api.synthesize({requestKey: 'server', route: {source: 'server'}} as never);
  try {
    api.cancel('local', {queuedOnly: true}); api.cancel('server', {queuedOnly: true});
    await Promise.resolve();
    expect(cancelQueued).toHaveBeenCalledExactlyOnceWith('local');
    expect(signals.every(signal => !signal.aborted)).toBe(true);
  } finally {for (const complete of completions) complete(); await Promise.all([local, server]);}
});
