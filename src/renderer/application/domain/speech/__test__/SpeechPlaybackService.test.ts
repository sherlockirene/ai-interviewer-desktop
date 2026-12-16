// 共享朗读编排回归：只观察合成/播放和自身状态，不接题目推进或评分端口。
import { describe, expect, it, vi } from 'vitest';
import type { SpeechAudio, TtsCapabilityRoute, TtsSynthesisRequest } from 'shared/tts/types';

import { SpeechPlaybackService } from '../SpeechPlaybackService';

const route = (key = 'local'): TtsCapabilityRoute => ({
  domain: 'tts', providerId: 'local-kokoro', source: 'local',
  serviceId: 'kokoro-v1_1', model: 'kokoro-v1_1', voiceId: '3',
  selectionKey: key, fallbackReason: null, baseUrl: '',
});
const audio: SpeechAudio = { bytes: new ArrayBuffer(44), mimeType: 'audio/wav' };
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const target = (key = 'q1') => ({
  scopeKey: 'exam1', questionKey: key, intent: { text: `题目 ${key}` },
});
const setup = async (maxAudioBytes?: number) => {
  const tts = {
    synthesize: vi.fn(async (_request: TtsSynthesisRequest) => audio), cancel: vi.fn(),
    getLocalStatus: vi.fn(async () => ({ ready: true })),
  };
  const callbacks: Array<(event: 'ended' | 'error') => void> = [];
  const player = {
    play: vi.fn(async (_audio: SpeechAudio, cb: (event: 'ended' | 'error') => void) => {
      callbacks.push(cb);
    }),
    stop: vi.fn(),
  };
  let id = 0;
  const service = new SpeechPlaybackService({
    tts, player, createRequestKey: () => `request-${++id}`, maxAudioBytes,
  });
  service.setTarget(target());
  return { service, tts, player, callbacks };
};

describe('SpeechPlaybackService', () => {
  it('离页立即结束等待，不依赖 Provider 响应取消', async () => {
    const { service, tts, player } = await setup();
    const result = deferred<SpeechAudio>();
    tts.synthesize.mockReturnValueOnce(result.promise);
    const pending = service.play(route());
    await vi.waitFor(() => expect(tts.synthesize).toHaveBeenCalledOnce());
    service.dispose();
    await pending;
    expect(tts.cancel).toHaveBeenCalledOnce();
    expect(player.play).not.toHaveBeenCalled();
    result.resolve(audio);
    await Promise.resolve();
    expect(player.play).not.toHaveBeenCalled();
  });

  it('play 启动尚未返回时也可停止，旧拒绝不污染新播放', async () => {
    const { service, tts, player } = await setup();
    const starting = deferred<void>();
    player.play.mockReturnValueOnce(starting.promise);
    const first = service.play(route());
    await vi.waitFor(() => expect(player.play).toHaveBeenCalledOnce());
    service.stop();
    await service.play(route());
    starting.reject(new Error('old play failure'));
    await first;
    expect(service.getSnapshot().status).toBe('playing');
    expect(tts.cancel).not.toHaveBeenCalled();
    expect(tts.synthesize).toHaveBeenCalledOnce();
  });

  it('一次合成后结束、停止和重播均复用缓存，不再次请求 Provider', async () => {
    const { service, tts, player, callbacks } = await setup();
    await service.play(route());
    expect(service.getSnapshot().status).toBe('playing');
    callbacks[0]('ended');
    expect(service.getSnapshot().status).toBe('idle');
    await service.play(route());
    service.stop();
    expect(service.getSnapshot().status).toBe('stopped');
    await service.play(route());
    expect(tts.synthesize).toHaveBeenCalledOnce();
    expect(player.play).toHaveBeenCalledTimes(3);
    expect(tts.cancel).not.toHaveBeenCalled();
  });

  it('重复点击合并在途请求，冻结意图和路由', async () => {
    const { service, tts, player } = await setup();
    const result = deferred<SpeechAudio>();
    tts.synthesize.mockReturnValueOnce(result.promise);
    const selected = route();
    const first = service.play(selected);
    selected.voiceId = '46';
    const second = service.play(route());
    await vi.waitFor(() => expect(tts.synthesize).toHaveBeenCalledOnce());
    const request = tts.synthesize.mock.calls[0][0];
    expect(request.route.voiceId).toBe('3');
    expect(Object.isFrozen(request.route)).toBe(true);
    expect(Object.isFrozen(request.intent)).toBe(true);
    expect(request.intent).toEqual({ text: '题目 q1' });
    result.resolve(audio);
    await Promise.all([first, second]);
    expect(player.play).toHaveBeenCalledOnce();
  });

  it('换题取消在途合成，迟到成功不得播放或覆盖新题状态', async () => {
    const { service, tts, player } = await setup();
    const result = deferred<SpeechAudio>();
    tts.synthesize.mockReturnValueOnce(result.promise);
    const first = service.play(route());
    await vi.waitFor(() => expect(tts.synthesize).toHaveBeenCalledOnce());
    service.setTarget(target('q2'));
    await service.play(route());
    result.resolve(audio);
    await first;
    expect(tts.cancel).toHaveBeenCalledExactlyOnceWith('request-1');
    expect(player.play).toHaveBeenCalledOnce();
    expect(service.getSnapshot()).toMatchObject({ questionKey: 'q2', status: 'playing' });
  });

  it('停止取消合成且迟到失败不显示错误，下一次可重新合成', async () => {
    const { service, tts, player } = await setup();
    const result = deferred<SpeechAudio>();
    tts.synthesize.mockReturnValueOnce(result.promise);
    const first = service.play(route());
    await vi.waitFor(() => expect(tts.synthesize).toHaveBeenCalledOnce());
    service.stop();
    service.stop();
    result.reject(new Error('late failure'));
    await first;
    expect(service.getSnapshot().status).toBe('stopped');
    expect(tts.cancel).toHaveBeenCalledOnce();
    expect(player.play).not.toHaveBeenCalled();
    await service.play(route());
    expect(tts.synthesize).toHaveBeenCalledTimes(2);
  });

  it('播放失败仍缓存已合成音频，重试不重新结算', async () => {
    const { service, tts, player, callbacks } = await setup();
    player.play.mockRejectedValueOnce(new Error('autoplay blocked'));
    await service.play(route());
    expect(service.getSnapshot()).toMatchObject({ status: 'error', errorPhase: 'playback' });
    await service.play(route());
    callbacks[0]('error');
    expect(service.getSnapshot().errorPhase).toBe('playback');
    await service.play(route());
    expect(tts.synthesize).toHaveBeenCalledOnce();
  });

  it('旧播放器终态与订阅者异常不改变当前题或新播放', async () => {
    const { service, callbacks } = await setup();
    service.subscribe(() => { throw new Error('observer'); });
    await service.play(route());
    service.setTarget(target('q2'));
    await service.play(route());
    callbacks[0]('error');
    expect(service.getSnapshot()).toMatchObject({ questionKey: 'q2', status: 'playing' });
    callbacks[1]('ended');
    expect(service.getSnapshot().status).toBe('idle');
  });

  it('更改模型音色身份重新合成，换题清空旧缓存', async () => {
    const { service, tts } = await setup();
    await service.play(route());
    await service.play(route('voice2'));
    service.setTarget(target('q2'));
    await service.play(route('voice2'));
    service.setTarget(target());
    await service.play(route());
    expect(tts.synthesize).toHaveBeenCalledTimes(4);
  });

  it('超限音频不得播放或缓存，合成错误允许显式重试', async () => {
    const { service, tts, player } = await setup(43);
    await service.play(route());
    expect(service.getSnapshot()).toMatchObject({ status: 'error', errorPhase: 'synthesis' });
    expect(player.play).not.toHaveBeenCalled();
    await service.play(route());
    expect(tts.synthesize).toHaveBeenCalledTimes(2);
  });

  it('离页释放缓存、订阅和播放器，dispose 后不能重新请求', async () => {
    const { service, tts, player, callbacks } = await setup();
    await service.play(route());
    const listener = vi.fn();
    service.subscribe(listener);
    service.dispose();
    const count = listener.mock.calls.length;
    callbacks[0]('ended');
    service.setTarget(target('q2'));
    await service.play(route());
    expect(service.getSnapshot().status).toBe('idle');
    expect(listener).toHaveBeenCalledTimes(count);
    expect(tts.synthesize).toHaveBeenCalledOnce();
    expect(player.stop).toHaveBeenCalled();
  });

  it('没有题干时不开始请求，相同目标不会取消当前播放', async () => {
    const { service, tts } = await setup();
    service.setTarget(null);
    await service.play(route());
    expect(tts.synthesize).not.toHaveBeenCalled();
    service.setTarget(target());
    await service.play(route());
    service.setTarget(target());
    expect(service.getSnapshot().status).toBe('playing');
    service.setTarget({ ...target(), intent: { text: '  ' } });
    await service.play(route());
    expect(tts.synthesize).toHaveBeenCalledOnce();
  });
});
