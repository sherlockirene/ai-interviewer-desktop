import { useQuestionSpeech } from '../useQuestionSpeech';
// @vitest-environment jsdom
// 两场景共享的朗读生命周期；外部仅提供已确认题干和录音禁用状态。
import { StrictMode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SpeechPlaybackService } from 'renderer/application/domain/speech/SpeechPlaybackService';
import { stopQuestionSpeech } from 'renderer/application/domain/speech/speechAudioFocus';
import type { SpeechPlaybackTarget } from 'renderer/application/domain/speech/speechPlaybackTypes';
import type { AudioPlaybackEvent } from 'renderer/facade/domain/AudioPlaybackPort';
import type { TtsSynthesisRequest } from 'shared/tts/types';

const route = { domain: 'tts' as const, providerId: 'local-kokoro', source: 'local' as const,
  serviceId: 'kokoro-v1_1', model: 'kokoro-v1_1', voiceId: '3',
  selectionKey: 'local', fallbackReason: null, baseUrl: '' };
const target = (questionKey = 'q1'): SpeechPlaybackTarget => ({
  scopeKey: 'session', questionKey, intent: { text: `题干 ${questionKey}` },
});
const setup = async (strict = false) => {
  const synthesize = vi.fn(async (_request: TtsSynthesisRequest) => ({ bytes: new ArrayBuffer(44), mimeType: 'audio/wav' as const }));
  const cancel = vi.fn();
  let ended: ((event: AudioPlaybackEvent) => void) | undefined;
  const play = vi.fn(async (_audio: unknown, cb: typeof ended) => { ended = cb; });
  const stop = vi.fn();
  const resolveRoute = vi.fn(async () => ({ status: 'available' as const, route }));
  const createRuntime = () => ({
    service: new SpeechPlaybackService({
      tts: { synthesize, cancel, getLocalStatus: async () => ({ ready: true }) },
      player: { play, stop }, createRequestKey: () => 'tts-request',
    }), resolveRoute,
  });
  const hook = renderHook(
    (props: { target: SpeechPlaybackTarget | null; blocked: boolean }) => useQuestionSpeech({ ...props, createRuntime }),
    { initialProps: { target: target() as SpeechPlaybackTarget | null, blocked: false },
      ...(strict ? { wrapper: StrictMode } : {}) },
  );
  return { ...hook, synthesize, cancel, play, stop, resolveRoute, finish: (event: AudioPlaybackEvent) => ended?.(event) };
};
afterEach(cleanup);
describe('useQuestionSpeech', () => {
  it('重复点击正在合成的题目不取消和重复请求', async () => {
    const hook = await setup();
    let resolve!: (value: { bytes: ArrayBuffer; mimeType: 'audio/wav' }) => void;
    hook.synthesize.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    let first!: Promise<void>;
    act(() => { first = hook.result.current.onPlay(); });
    await waitFor(() => expect(hook.synthesize).toHaveBeenCalledOnce());
    await act(async () => { await hook.result.current.onPlay(); });
    expect(hook.cancel).not.toHaveBeenCalled();
    resolve({ bytes: new ArrayBuffer(44), mimeType: 'audio/wav' });
    await act(async () => { await first; });
    expect(hook.synthesize).toHaveBeenCalledOnce();
  });

  it('默认不自动合成，显式朗读和重播只合成题干一次', async () => {
    const hook = await setup();
    expect(hook.synthesize).not.toHaveBeenCalled();
    await act(async () => { await hook.result.current.onPlay(); });
    expect(hook.result.current.status).toBe('playing');
    expect(hook.synthesize.mock.calls[0][0].intent).toEqual({ text: '题干 q1' });
    act(() => hook.finish('ended'));
    expect(hook.result.current.status).toBe('idle');
    await act(async () => { await hook.result.current.onPlay(); });
    expect(hook.synthesize).toHaveBeenCalledOnce();
    expect(hook.play).toHaveBeenCalledTimes(2);
  });
  it('换题或离页使资源检测的迟到结果失效', async () => {
    const hook = await setup();
    let resolve!: (value: { status: 'available'; route: typeof route }) => void;
    hook.resolveRoute.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    let pending!: Promise<void>;
    act(() => { pending = hook.result.current.onPlay(); });
    hook.rerender({ target: target('q2'), blocked: false });
    await act(async () => { resolve({ status: 'available', route }); await pending; });
    expect(hook.synthesize).not.toHaveBeenCalled();
    expect(hook.result.current.status).toBe('idle');
  });
  it('新录音的焦点请求停止朗读和在途探测；录音期间禁用朗读', async () => {
    const hook = await setup();
    await act(async () => { await hook.result.current.onPlay(); });
    act(() => stopQuestionSpeech());
    expect(hook.result.current.status).toBe('stopped');
    hook.rerender({ target: target(), blocked: true });
    expect(hook.result.current.canPlay).toBe(false);
    await act(async () => { await hook.result.current.onPlay(); });
    expect(hook.synthesize).toHaveBeenCalledOnce();
  });
  it('显式云端配置失效显示错误，不偷偷启用本地，也不调用合成', async () => {
    const hook = await setup();
    hook.resolveRoute.mockResolvedValueOnce({ status: 'unavailable', error: { code: 'provider_not_configured' } } as never);
    await act(async () => { await hook.result.current.onPlay(); });
    expect(hook.result.current.status).toBe('error');
    expect(hook.synthesize).not.toHaveBeenCalled();
    await act(async () => { await hook.result.current.onPlay(); });
    expect(hook.result.current.status).toBe('playing');
  });
  it('StrictMode 重新挂载可朗读，真正离页取消且不影响其他页面', async () => {
    const hook = await setup(true);
    await act(async () => { await hook.result.current.onPlay(); });
    expect(hook.result.current.status).toBe('playing');
    hook.unmount();
    expect(hook.stop).toHaveBeenCalled();
    const calls = hook.stop.mock.calls.length;
    stopQuestionSpeech();
    expect(hook.stop).toHaveBeenCalledTimes(calls);
  });
  it('空题干不启用朗读，停止探测后不出现失败状态', async () => {
    const hook = await setup();
    hook.rerender({ target: null, blocked: false });
    expect(hook.result.current.canPlay).toBe(false);
    await act(async () => { await hook.result.current.onPlay(); });
    expect(hook.resolveRoute).not.toHaveBeenCalled();
  });
});
