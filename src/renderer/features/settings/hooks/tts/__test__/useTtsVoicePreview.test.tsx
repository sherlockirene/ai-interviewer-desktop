// @vitest-environment jsdom
// 音色试听复用正式播放服务，仅替换媒体和合成 IO。
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { speechFixture } from 'renderer/__test__/questionSpeechRuntimeFixture';
import { buildTtsSettingsState } from 'renderer/features/settings/model/ttsSettingsModel';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useTtsVoicePreview } from '../useTtsVoicePreview';

const notifications = vi.hoisted(() => ({ notify: vi.fn(() => ({ id: 'preview-error' })), dismiss: vi.fn() }));
vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({ getNotificationRuntime: () => ({ center: notifications }) }));
vi.mock(
  'renderer/application/runtime/factories/createQuestionSpeechRuntime',
  async () => {
    const fixture = await import(
      'renderer/__test__/questionSpeechRuntimeFixture'
    );
    return { createQuestionSpeechRuntime: fixture.createQuestionSpeechRuntime };
  }
);
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const setup = () => {
  const settings = structuredClone(DEFAULT_SETTINGS);
  const build = () =>
    buildTtsSettingsState({
      settings,
      summaries: {},
      drafts: {},
      localStatusByService: { 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } },
      localLoading: false,
      loadingKeys: new Set(),
      runtimeServiceKeys: ['local-kokoro:kokoro-v1_1'],
    });
  const hook = renderHook(() =>
    useTtsVoicePreview({
      cards: build().cards,
      resolveRoute: key => build().routes[key] ?? null,
    })
  );
  return {
    ...hook,
    settings,
    key: build().cards.find(card => card.source === 'local')!.key,
  };
};
it('点击试听才合成，使用候选音色且不提交正式能力选择，重播复用音频', async () => {
  const hook = setup();
  expect(speechFixture.synthesize).not.toHaveBeenCalled();
  act(() => hook.result.current.onPreview(hook.key));
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  expect(speechFixture.synthesize.mock.calls[0][0]).toMatchObject({
    route: { source: 'local', voiceId: '3' },
    intent: { language: 'zh' },
  });
  expect(hook.settings.capabilitySelectionByDomain.tts).toBeUndefined();
  act(() => hook.result.current.onStop());
  act(() => hook.result.current.onPreview(hook.key));
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  expect(speechFixture.synthesize).toHaveBeenCalledTimes(1);
});
it('切换音色停止旧播放，下次明确点击才试听新音色；离页停止播放', async () => {
  const hook = setup();
  act(() => hook.result.current.onPreview(hook.key));
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  hook.settings.ttsVoiceByService[hook.key] = '0';
  hook.rerender();
  expect(speechFixture.stop).toHaveBeenCalled();
  expect(speechFixture.synthesize).toHaveBeenCalledTimes(1);
  act(() => hook.result.current.onPreview(hook.key));
  await waitFor(() =>
    expect(speechFixture.synthesize).toHaveBeenCalledTimes(2)
  );
  expect(speechFixture.synthesize.mock.calls[1][0]).toMatchObject({
    route: { voiceId: '0' },
    intent: { language: 'en' },
  });
  const before = speechFixture.stop.mock.calls.length;
  hook.unmount();
  expect(speechFixture.stop.mock.calls.length).toBeGreaterThan(before);
});
it('合成失败显示可重试错误，未知或云端卡不会触发本地试听', async () => {
  const hook = setup();
  act(() => hook.result.current.onPreview('unknown'));
  expect(speechFixture.synthesize).not.toHaveBeenCalled();
  speechFixture.synthesize.mockRejectedValueOnce(new Error('test unavailable'));
  act(() => hook.result.current.onPreview(hook.key));
  await waitFor(() => expect(hook.result.current.status).toBe('error'));
  expect(hook.result.current.errorPhase).toBe('synthesis');
  expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ code: 'tts_preview_failed' }));
  act(() => hook.result.current.onPreview(hook.key));
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
});

it('试听合成期间换音色会取消，迟到结果不播放', async () => {
  const hook = setup();
  let resolve!: (value: { bytes: ArrayBuffer; mimeType: 'audio/wav' }) => void;
  speechFixture.synthesize.mockReturnValueOnce(
    new Promise(done => {
      resolve = done;
    })
  );
  const callbacks = speechFixture.callbacks.length;
  act(() => hook.result.current.onPreview(hook.key));
  await waitFor(() => expect(speechFixture.synthesize).toHaveBeenCalledOnce());
  hook.settings.ttsVoiceByService[hook.key] = '46';
  hook.rerender();
  expect(speechFixture.cancel).toHaveBeenCalledOnce();
  await act(async () => {
    resolve({ bytes: new ArrayBuffer(44), mimeType: 'audio/wav' });
  });
  expect(speechFixture.callbacks).toHaveLength(callbacks);
});

it('试听播放失败与模型合成失败分开反馈，不把输出设备错误归为缺少资源', async () => {
  const hook = setup();
  act(() => hook.result.current.onPreview(hook.key));
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  act(() => speechFixture.callbacks.at(-1)?.('error'));
  expect(hook.result.current.status).toBe('error');
  expect(hook.result.current.errorPhase).toBe('playback');
});
