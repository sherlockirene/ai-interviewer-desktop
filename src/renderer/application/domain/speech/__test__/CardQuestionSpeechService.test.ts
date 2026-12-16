// 题目资产跨播放和预取持久复用，合成来源仍由现有路由决定。
import { expect, it, vi } from 'vitest';
import { CardQuestionSpeechService } from '../CardQuestionSpeechService';
import type { CardQuestionSpeechAsset } from 'shared/tts/cardQuestionSpeech';
const route = { domain: 'tts' as const, providerId: 'local-kokoro', serviceId: 'kokoro-v1_1', model: 'kokoro-v1_1', voiceId: '3', source: 'local' as const, baseUrl: '', selectionKey: 'route', fallbackReason: null };
const setup = () => {
  const assets = new Map<string, CardQuestionSpeechAsset>();
  const synthesize = vi.fn(async () => ({ bytes: new ArrayBuffer(48), mimeType: 'audio/wav' as const }));
  const resolveRoute = vi.fn(async () => ({ status: 'available' as const, route }));
  let id = 0;
  const deps = {
    storage: { getCardQuestionSpeech: async (key: string) => assets.get(key) ?? null,
      saveCardQuestionSpeech: vi.fn(async ({ asset }: { asset: CardQuestionSpeechAsset }) => { assets.set(asset.cardId, asset); return asset; }) },
    getCard: vi.fn(async (cardId: string) => ({ cardId, questionText: `Q ${cardId}` })),
    tts: { synthesize, cancel: vi.fn(), getLocalStatus: async () => ({ ready: true }) },
    resolveRoute, now: () => 1, createId: () => `speech-${++id}`,
  };
  return { deps, assets, synthesize, resolveRoute, service: new CardQuestionSpeechService(deps) };
};
it('预取/播放并发只生成一次，服务重建后读取持久资产不再探测 Provider', async () => {
  const { service, deps, synthesize, resolveRoute } = setup();
  const [a, b] = await Promise.all([service.ensure('c'), service.ensure('c')]);
  expect(a).toEqual(b); expect(synthesize).toHaveBeenCalledTimes(1);
  resolveRoute.mockRejectedValueOnce(new Error('no credential'));
  const restarted = new CardQuestionSpeechService(deps);
  expect(await restarted.ensure('c')).toEqual(a);
  expect(resolveRoute).toHaveBeenCalledTimes(1);
});
it('仅显式重新生成才替换，失败保留旧音频，成功按旧资产身份替换', async () => {
  const { service, synthesize, assets, deps } = setup();
  const old = await service.ensure('c');
  synthesize.mockRejectedValueOnce(new Error('offline'));
  await expect(service.ensure('c', true)).rejects.toThrow('offline');
  expect(assets.get('c')).toEqual(old);
  const next = await service.ensure('c', true);
  expect(next.id).not.toBe(old.id);
  expect(deps.storage.saveCardQuestionSpeech).toHaveBeenLastCalledWith({ asset: next, replaceAssetId: old.id });
});
it('模拟面试按当前模型与音色复用或重新生成题目语音', async () => {
  const { service, synthesize, resolveRoute, assets } = setup();
  const first = await service.ensureCurrentVoice('c');
  expect(await service.ensureCurrentVoice('c')).toEqual(first);
  expect(synthesize).toHaveBeenCalledTimes(1);
  resolveRoute.mockResolvedValue({ status: 'available', route: { ...route, model: 'new-model', voiceId: 'new-voice' } });
  const second = await service.ensureCurrentVoice('c');
  expect(second.id).not.toBe(first.id);
  expect(second.voice).toMatchObject({ model: 'new-model', voiceId: 'new-voice' });
  synthesize.mockRejectedValueOnce(new Error('offline'));
  resolveRoute.mockResolvedValue({ status: 'available', route: { ...route, model: 'third-model' } });
  await expect(service.ensureCurrentVoice('c')).rejects.toThrow('offline');
  expect(assets.get('c')).toEqual(second);
});
it('单次模拟面试朗读冻结所选音色，设置中途变化不改变本次请求', async () => {
  const { service, resolveRoute, synthesize } = setup();
  resolveRoute.mockResolvedValueOnce({ status: 'available', route });
  resolveRoute.mockResolvedValue({ status: 'available', route: { ...route, voiceId: 'changed' } });
  const saved = await service.ensureCurrentVoice('c');
  expect(synthesize).toHaveBeenCalledWith(expect.objectContaining({ route: expect.objectContaining({ voiceId: '3' }) }));
  expect(saved.voice.voiceId).toBe('3');
});
it('题目修改后生成新语音，不能重播旧题的音频', async () => {
  const { service, deps, synthesize } = setup();
  const old = await service.ensureCurrentVoice('c');
  deps.getCard.mockResolvedValue({ cardId: 'c', questionText: '修改后的问题' });
  const next = await service.ensureCurrentVoice('c');
  expect(next.id).not.toBe(old.id);
  expect(synthesize).toHaveBeenLastCalledWith(expect.objectContaining({ intent: { text: '修改后的问题' } }));
});
it('取消重建真实取消语音请求，迟到结果不会替换旧资产', async () => {
  const { service, deps, synthesize, assets } = setup();
  const old = await service.ensure('c');
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  synthesize.mockImplementationOnce(async () => { await pending; return old.audio; });
  const request = service.ensure('c', true);
  await vi.waitFor(() => expect(synthesize).toHaveBeenCalledTimes(2));
  service.cancel('c');
  expect(deps.tts.cancel).toHaveBeenCalledWith('speech-2');
  finish();
  await expect(request).rejects.toThrow('card_speech_cancelled');
  expect(assets.get('c')).toEqual(old);
});
it('预取窗口只取三张，合成串行；未知/删除卡片和变化题干不会静默重建', async () => {
  const { service, deps, synthesize } = setup();
  let running = 0, peak = 0;
  synthesize.mockImplementation(async () => {
    peak = Math.max(peak, ++running); await Promise.resolve(); running--;
    return { bytes: new ArrayBuffer(48), mimeType: 'audio/wav' as const };
  });
  await service.prefetch(['a','b','c','d']);
  expect(synthesize).toHaveBeenCalledTimes(3); expect(peak).toBe(1);
  deps.getCard.mockResolvedValueOnce(null as never);
  await expect(service.ensure('gone')).rejects.toThrow('card_speech_card_unavailable');
  deps.getCard.mockResolvedValueOnce({ cardId: 'a', questionText: 'changed' });
  await expect(service.ensure('a')).rejects.toThrow('card_speech_question_changed');
  expect(synthesize).toHaveBeenCalledTimes(3);
});

it('后台慢合成不阻塞其他卡片已有音频读取', async () => {
  const {service, synthesize} = setup();
  const cached = await service.ensure('cached');
  let release!: () => void;
  const waiting = new Promise<void>(resolve => {release = resolve;});
  synthesize.mockImplementationOnce(async () => {await waiting; return cached.audio;});
  const background = service.prefetch(['slow']);
  await vi.waitFor(() => expect(synthesize).toHaveBeenCalledTimes(2));
  let read = false;
  const playback = service.ensure('cached').then(asset => {expect(asset).toEqual(cached); read = true;});
  try {await vi.waitFor(() => expect(read).toBe(true), {timeout: 100});}
  finally {release(); await Promise.all([background, playback]);}
});

it('显式重建未完成时旧资产仍可立即重播', async () => {
  const {service, synthesize} = setup();
  const cached = await service.ensure('a');
  let release!: () => void;
  const waiting = new Promise<void>(resolve => {release = resolve;});
  synthesize.mockImplementationOnce(async () => {await waiting; return cached.audio;});
  const regeneration = service.ensure('a', true);
  await vi.waitFor(() => expect(synthesize).toHaveBeenCalledTimes(2));
  let read = false;
  const playback = service.ensure('a').then(asset => {expect(asset).toEqual(cached); read = true;});
  try {await vi.waitFor(() => expect(read).toBe(true), {timeout: 100});}
  finally {release(); await Promise.all([regeneration, playback]);}
});

it('预取读取期间窗口失效，不再调用供应商', async () => {
  const {service, deps, synthesize} = setup();
  let release!: () => void;
  const waiting = new Promise<void>(resolve => {release = resolve;});
  deps.getCard.mockImplementationOnce(async cardId => {await waiting; return {cardId, questionText: `Q ${cardId}`};});
  const prefetch = service.prefetch(['a', 'b', 'c']);
  await vi.waitFor(() => expect(deps.getCard).toHaveBeenCalled());
  service.stopPrefetch(); release(); await prefetch;
  expect(synthesize).not.toHaveBeenCalled();
});

it('预取仅携带后台执行优先级，业务意图保持文字输入', async () => {
  const {service, synthesize} = setup();
  await service.prefetch(['a']);
  expect(synthesize).toHaveBeenCalledWith(expect.objectContaining({
    priority: 'background', intent: {text: 'Q a'},
  }));
});

it('离页清理仅取消无人消费的排队预取，不取消当前题合成', async () => {
  const {service, deps, synthesize} = setup();
  let release!: () => void;
  const waiting = new Promise<void>(resolve => {release = resolve;});
  synthesize.mockImplementation(async () => {await waiting; return {bytes: new ArrayBuffer(48), mimeType: 'audio/wav'};});
  const prefetch = service.prefetch(['a', 'b']);
  await vi.waitFor(() => expect(synthesize).toHaveBeenCalledOnce());
  service.stopPrefetch();
  expect(deps.tts.cancel).toHaveBeenCalledWith('speech-1', {queuedOnly: true});
  release(); await prefetch; expect(synthesize).toHaveBeenCalledOnce();
});


it('新预取窗口保留重叠任务，当前题接管后不被窗口清理取消', async () => {
  const {service, deps, synthesize} = setup();
  let release!: () => void;
  const waiting = new Promise<void>(resolve => {release = resolve;});
  const audio = {bytes: new ArrayBuffer(48), mimeType: 'audio/wav' as const};
  synthesize.mockImplementationOnce(async () => {await waiting; return audio;});
  const first = service.prefetch(['a', 'b', 'c']);
  await vi.waitFor(() => expect(synthesize).toHaveBeenCalledOnce());
  const second = service.prefetch(['a', 'c']);
  const playback = service.ensure('a');
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  service.stopPrefetch();
  expect(deps.tts.cancel).not.toHaveBeenCalled();
  release(); await Promise.all([first, second, playback]);
  expect(synthesize).toHaveBeenCalledOnce();
});
