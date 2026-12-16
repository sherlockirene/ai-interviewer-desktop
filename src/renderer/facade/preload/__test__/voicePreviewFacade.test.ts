/** 中文：官方样音只请求静态资源，取消、错误与大小限制不触发收费合成。 */
import { describe, expect, it, vi } from 'vitest';
import type { TtsFacade } from '../../domain/TtsFacade';
import { createVoicePreviewFacade } from '../voicePreviewFacade';
const request = { requestKey: 'sample', route: { source: 'byok' }, intent: { text: 'preview' } } as Parameters<TtsFacade['synthesize']>[0];
const setup = () => {
  const local = { synthesize: vi.fn(), cancel: vi.fn(), getLocalStatus: vi.fn() };
  const wav = new Uint8Array(44); wav.set([82,73,70,70]); wav.set([87,65,86,69],8);
  const fetcher = vi.fn(async () => new Response(wav, { headers: { 'content-type': 'audio/wav' } }));
  const facade = createVoicePreviewFacade({ local, fetcher, resolveSampleUrl: () => 'https://official.example/sample.wav' });
  return { local, fetcher, facade };
};
describe('公开音色样音', () => {
  it('BYOK 与 Server 都只下载官方 WAV，不发起合成', async () => {
    const { facade, fetcher, local } = setup();
    for (const source of ['byok','server'] as const) {
      expect((await facade.synthesize({ ...request, route: { ...request.route, source } })).bytes.byteLength).toBe(44);
    }
    expect(fetcher).toHaveBeenCalledWith('https://official.example/sample.wav', expect.objectContaining({ credentials: 'omit', redirect: 'error', signal: expect.any(AbortSignal) }));
    expect(local.synthesize).not.toHaveBeenCalled();
  });
  it('Local 仍委托已有合成端口', async () => {
    const { facade, local } = setup();
    await facade.synthesize({ ...request, route: { ...request.route, source: 'local' } });
    expect(local.synthesize).toHaveBeenCalledOnce();
  });
  it('云端缺少样音不会降级到收费合成', async () => {
    const { local } = setup();
    const facade = createVoicePreviewFacade({ local, resolveSampleUrl: () => undefined });
    await expect(facade.synthesize(request)).rejects.toMatchObject({ reason: 'tts_preview_unavailable' });
    expect(local.synthesize).not.toHaveBeenCalled();
  });
});
it('取消下载通过同一请求键终止，且不取消 Local 合成', async () => {
  const local = { synthesize: vi.fn(), cancel: vi.fn(), getLocalStatus: vi.fn() };
  const facade = createVoicePreviewFacade({ local, resolveSampleUrl: () => 'https://official.example/sample.wav', fetcher: vi.fn((_url: RequestInfo | URL, options?: RequestInit) => new Promise<Response>((_resolve, reject) => options?.signal?.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError'))))) });
  const pending = facade.synthesize(request);
  facade.cancel(request.requestKey);
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(local.cancel).not.toHaveBeenCalled();
});
it('拒绝损坏音频且不降级合成', async () => {
  const local = { synthesize: vi.fn(), cancel: vi.fn(), getLocalStatus: vi.fn() };
  const facade = createVoicePreviewFacade({ local, resolveSampleUrl: () => 'https://official.example/sample.wav', fetcher: vi.fn(async () => new Response(new Uint8Array(44))) });
  await expect(facade.synthesize(request)).rejects.toThrow('tts_preview_audio_invalid');
  expect(local.synthesize).not.toHaveBeenCalled();
});
