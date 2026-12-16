/** 中文：TTS Facade 只转发数据与 IO，不选择 Provider 或改变业务状态。 */
import { expect, it, vi } from 'vitest';
import { PreloadTtsFacade } from '../ttsFacade';
it('forwards requests and cancellation through the one TTS port', async () => {
  const audio = { bytes: new ArrayBuffer(44), mimeType: 'audio/wav' as const };
  const api = {
    synthesize: vi.fn().mockResolvedValue(audio),
    cancel: vi.fn(),
    getLocalStatus: vi.fn().mockResolvedValue({ ready: true }),
  };
  const facade = new PreloadTtsFacade(() => api);
  expect(await facade.getLocalStatus()).toEqual({ ready: true });
  const request = { requestKey: 'tts-one' } as never;
  expect(await facade.synthesize(request)).toBe(audio);
  facade.cancel('tts-one');
  expect(api.synthesize).toHaveBeenCalledWith(request);
  expect(api.cancel).toHaveBeenCalledWith('tts-one');
});
it('reports absent Local runtime without requiring authentication', async () => {
  const facade = new PreloadTtsFacade(() => undefined);
  expect(await facade.getLocalStatus()).toEqual({
    ready: false,
    reason: 'tts_runtime_unavailable',
  });
});
