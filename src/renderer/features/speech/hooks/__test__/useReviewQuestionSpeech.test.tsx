// @vitest-environment jsdom
// 复习/考试卡片出现时自动朗读；揭晓、关闭和录音都不允许迟到播放。
import { StrictMode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createQuestionSpeechRuntime, speechFixture } from 'renderer/__test__/questionSpeechRuntimeFixture';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { useReviewQuestionSpeech } from '../useReviewQuestionSpeech';

afterEach(() => { cleanup(); vi.clearAllMocks(); useSettingsStore.setState({ ttsAutoReadEnabled: true }); });
const setup = (strict = false) => {
  useSettingsStore.setState({ ttsAutoReadEnabled: true });
  const prefetch = vi.fn(async (_ids: readonly string[]) => undefined);
  const regenerate = vi.fn(async (_id: string): Promise<void> => undefined);
  const stopPrefetch = vi.fn();
  const createRuntime = () => ({ ...createQuestionSpeechRuntime(), prefetch, regenerate, stopPrefetch, cancelRegenerate: vi.fn() });
  const props = { card: { cardId: 'c1', questionText: '只读题干' }, visitKey: 'v1',
    queueCardIds: ['c1','c2','c3','c4'], queueIndex: 0, revealed: false, blocked: false };
  const hook = renderHook(input => useReviewQuestionSpeech({ ...input, createRuntime }), { initialProps: props, ...(strict ? { wrapper: StrictMode } : {}) });
  return { ...hook, props, prefetch, regenerate, stopPrefetch };
};
it('卡片出现自动朗读一次，预取三张；重渲染不重复朗读，新卡出现再自动朗读', async () => {
  const hook = setup();
  await waitFor(() => expect(speechFixture.synthesize).toHaveBeenCalledTimes(1));
  expect(hook.prefetch).toHaveBeenCalledWith(['c1','c2','c3']);
  expect(speechFixture.synthesize.mock.calls[0][0].intent).toEqual({ text: '只读题干' });
  hook.rerender({ ...hook.props });
  expect(speechFixture.synthesize).toHaveBeenCalledTimes(1);
  hook.rerender({ ...hook.props, card: { cardId: 'c2', questionText: '第二题' }, visitKey: 'v2', queueIndex: 1 });
  await waitFor(() => expect(speechFixture.synthesize).toHaveBeenCalledTimes(2));
});
it('开关关闭立即停止并保持偏好，下一张不自动播；重新开启读当前题', async () => {
  const hook = setup();
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  act(() => hook.result.current.onAutoReadChange(false));
  expect(useSettingsStore.getState().ttsAutoReadEnabled).toBe(false);
  const count = speechFixture.synthesize.mock.calls.length;
  hook.rerender({ ...hook.props, card: { cardId: 'c2', questionText: '第二题' }, visitKey: 'v2', queueIndex: 1 });
  expect(speechFixture.synthesize).toHaveBeenCalledTimes(count);
  act(() => hook.result.current.onAutoReadChange(true));
  await waitFor(() => expect(speechFixture.synthesize).toHaveBeenCalledTimes(count + 1));
});
it('揭晓或录音时停止；历史详情不启用；显式重新生成委托资产服务', async () => {
  const hook = setup();
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  hook.rerender({ ...hook.props, revealed: true });
  expect(hook.result.current.canPlay).toBe(false);
  expect(speechFixture.stop).toHaveBeenCalled();
  hook.rerender({ ...hook.props, blocked: true });
  expect(hook.result.current.canPlay).toBe(false);
  hook.rerender({ ...hook.props });
  await act(async () => hook.result.current.onRegenerate());
  expect(hook.regenerate).toHaveBeenCalledWith('c1');
});

it('StrictMode 首次进入也能自动播放，清理的旧实例不吞掉首播', async () => {
  const hook = setup(true);
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  expect(speechFixture.synthesize).toHaveBeenCalledTimes(1);
});

it('重新生成途中停止或关闭自动朗读，迟到资产保存后也不能偷偷播放', async () => {
  const hook = setup();
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  let finish!: () => void;
  hook.regenerate.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.onRegenerate(); });
  const callbacks = speechFixture.callbacks.length;
  act(() => hook.result.current.onStop());
  await act(async () => { finish(); await pending; });
  expect(speechFixture.callbacks).toHaveLength(callbacks);
});

it('重新生成途中开始录音，迟到结果不能恢复旧的朗读', async () => {
  const hook = setup();
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  let finish!: () => void;
  hook.regenerate.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.onRegenerate(); });
  hook.rerender({ ...hook.props, blocked: true });
  const callbacks = speechFixture.callbacks.length;
  await act(async () => { finish(); await pending; });
  expect(speechFixture.callbacks).toHaveLength(callbacks);
});

it('播放失败仅进入通知中心，重渲染不重复报告，重建失败也有安全记录', async () => {
  const { getNotificationRuntime } = await import('renderer/application/runtime/bootstrap/notificationRuntime');
  const center = getNotificationRuntime().center; center.clear();
  const hook = setup();
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  act(() => speechFixture.callbacks.at(-1)?.('error'));
  await waitFor(() => expect(center.getState().history.some(item => item.reason === 'tts_playback_failed')).toBe(true));
  const before = center.getState().history.find(item => item.reason === 'tts_playback_failed')!.occurrences;
  hook.rerender({...hook.props});
  expect(center.getState().history.find(item => item.reason === 'tts_playback_failed')?.occurrences).toBe(before);
  hook.regenerate.mockRejectedValueOnce(new Error('private provider details'));
  await act(async () => hook.result.current.onRegenerate());
  expect(center.getState().history.some(item => item.reason === 'tts_regeneration_failed')).toBe(true);
  expect(center.getState().messages).toHaveLength(0);
  expect(JSON.stringify(center.getState().history)).not.toContain('private provider details');
  center.clear();
});


it('切题替换窗口而不先清空重叠预取，离页仍清理', async () => {
  const hook = setup();
  await waitFor(() => expect(hook.result.current.status).toBe('playing'));
  hook.stopPrefetch.mockClear();
  hook.rerender({...hook.props, card: {cardId: 'c2', questionText: '第二题'}, visitKey: 'v2', queueIndex: 1});
  await waitFor(() => expect(hook.prefetch).toHaveBeenLastCalledWith(['c2','c3','c4']));
  expect(hook.stopPrefetch).not.toHaveBeenCalled();
  hook.unmount(); expect(hook.stopPrefetch).toHaveBeenCalledOnce();
});
