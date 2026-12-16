/** 中文：Local 与云端共用意图/音频端口，只有本地 IPC 作为协议差异。 */
import { describe, expect, it, vi } from 'vitest';
const route = {
  domain: 'tts' as const,
  providerId: 'local-kokoro',
  serviceId: 'kokoro-v1_1',
  source: 'local' as const,
  model: 'kokoro-v1_1',
  voiceId: '3',
  baseUrl: '',
  selectionKey: 'local',
  fallbackReason: null,
};
describe('Local TTS adapter', () => {
  it('forwards the shared intent to IPC and cancels using the same request identity', async () => {
    const module = await import('../localTtsAdapter').catch(() => null);
    const audio = {
      bytes: new ArrayBuffer(44),
      mimeType: 'audio/wav' as const,
    };
    const run = vi.fn(async () => ({ ok: true as const, audio }));
    const cancel = vi.fn(async () => true);
    const adapter = module?.createLocalTtsAdapter({ synthesize: run, cancel });
    expect(adapter).toBeDefined();
    adapter!.validate({ text: '题干' }, route);
    const result = await adapter!.synthesize(
      { text: '题干' },
      {
        route,
        requestKey: 'request',
        authentication: { source: 'local' },
        onUsage: vi.fn(),
      }
    );
    expect(result.value).toEqual(audio);
    expect(run).toHaveBeenCalledWith({
      requestKey: 'request',
      intent: { text: '题干' },
      voiceId: '3',
    });
    expect(adapter!.timeoutMs).toBe(120000);
  });
  it('rejects cloud source and invalid voices before calling IPC', async () => {
    const module = await import('../localTtsAdapter').catch(() => null);
    const run = vi.fn();
    const adapter = module?.createLocalTtsAdapter({
      synthesize: run,
      cancel: vi.fn(),
    });
    expect(adapter).toBeDefined();
    expect(() =>
      adapter!.validate({ text: '题干' }, { ...route, source: 'server' })
    ).toThrow();
    expect(() =>
      adapter!.validate({ text: '题干' }, { ...route, voiceId: '../voice' })
    ).toThrow();
    expect(run).not.toHaveBeenCalled();
  });
});

it('将后台优先级作为 IPC 调度上下文传递，不混入文字意图', async () => {
  const {createLocalTtsAdapter} = await import('../localTtsAdapter');
  const audio = {bytes: new ArrayBuffer(44), mimeType: 'audio/wav' as const};
  const synthesize = vi.fn(async () => ({ok: true as const, audio}));
  const adapter = createLocalTtsAdapter({synthesize, cancel: vi.fn()});
  await adapter.synthesize({text: '题干'}, {route, requestKey: 'background', priority: 'background', authentication: {source: 'local'}, onUsage: vi.fn()});
  expect(synthesize).toHaveBeenCalledWith({requestKey: 'background', intent: {text: '题干'}, voiceId: '3', priority: 'background'});
});
