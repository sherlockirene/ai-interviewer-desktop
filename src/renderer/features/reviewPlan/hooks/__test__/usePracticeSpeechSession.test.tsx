// 复习语音协调器必须只持久化 final，并用既有累积捕获动作驱动批量模式。
// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePracticeSpeechSession } from '../usePracticeSpeechSession';

const availableState = {
  mode: 'continuous_session' as const,
  availability: 'available' as const,
  captureStatus: 'idle' as const,
  recognitionStatus: 'idle' as const,
  devices: [{ id: 'mic-1', label: '麦克风', selected: true }],
};

describe('usePracticeSpeechSession', () => {
  it('开始与揭晓在同一事件批次发生时仍停止采集', async () => {
    let finishStart!: () => void;
    const service = { detect: vi.fn(async () => availableState), subscribeTranscript: vi.fn(() => vi.fn()), start: vi.fn(() => new Promise<void>(resolve => { finishStart = resolve; })), stop: vi.fn(async () => ({ text: '', bindings: [] })) };
    const hook = renderHook(() => usePracticeSpeechSession({ service: service as never, appendSpeech: vi.fn() }));
    await waitFor(() => expect(hook.result.current.speech.availability).toBe('available'));
    let starting!: Promise<void>;
    let reveal!: Promise<void>;
    act(() => { starting = hook.result.current.toggleCapture(); reveal = hook.result.current.stopForReveal(); });
    await act(async () => { finishStart(); await starting; await reveal; });
    expect(service.stop).toHaveBeenCalledOnce();
  });
  it('两次独立采集可以写入相同的最终识别文字', async () => {
    let listener!: (event: { kind: 'partial' | 'final'; text: string }) => void;
    const appendSpeech = vi.fn(async () => undefined);
    const service = { detect: vi.fn(async () => availableState), subscribeTranscript: vi.fn(callback => { listener = callback; return vi.fn(); }), start: vi.fn(async () => undefined), stop: vi.fn(async () => ({ text: '', bindings: [] })) };
    const hook = renderHook(() => usePracticeSpeechSession({ service: service as never, appendSpeech }));
    await waitFor(() => expect(hook.result.current.speech.availability).toBe('available'));
    await act(async () => hook.result.current.toggleCapture());
    await act(async () => { listener({ kind: 'final', text: '相同的回答' }); });
    await act(async () => hook.result.current.toggleCapture());
    await act(async () => hook.result.current.toggleCapture());
    await act(async () => { listener({ kind: 'final', text: '相同的回答' }); });
    await waitFor(() => expect(appendSpeech).toHaveBeenCalledTimes(2));
  });
  it('累积识别途中揭晓后不得恢复录音', async () => {
    let finishRecognition!: () => void;
    const service = { detect: vi.fn(async () => ({ ...availableState, mode: 'buffered_submit' as const })), subscribeTranscript: vi.fn(() => vi.fn()), start: vi.fn(async () => undefined), stop: vi.fn(async () => ({ text: '', bindings: [] })), submitBuffered: vi.fn(() => new Promise<{ text: string; bindings: [] }>(resolve => { finishRecognition = () => resolve({ text: '回答', bindings: [] }); })) };
    const hook = renderHook(() => usePracticeSpeechSession({ service: service as never, appendSpeech: vi.fn(async () => undefined) }));
    await waitFor(() => expect(hook.result.current.speech.availability).toBe('available'));
    await act(async () => hook.result.current.toggleCapture());
    let pending!: Promise<void>;
    act(() => { pending = hook.result.current.autoSubmitBuffered(); });
    await waitFor(() => expect(service.submitBuffered).toHaveBeenCalledOnce());
    let reveal!: Promise<void>;
    act(() => { reveal = hook.result.current.stopForReveal(); });
    await act(async () => { finishRecognition(); await pending; await reveal; });
    expect(service.start).toHaveBeenCalledOnce();
  });
  it('揭晓和卸载同时停止时只调用一次底层停止', async () => {
    let finishStop!: () => void;
    const service = { detect: vi.fn(async () => availableState), subscribeTranscript: vi.fn(() => vi.fn()), start: vi.fn(async () => undefined), stop: vi.fn(() => new Promise<{ text: string; bindings: [] }>(resolve => { finishStop = () => resolve({ text: '', bindings: [] }); })) };
    const hook = renderHook(() => usePracticeSpeechSession({ service: service as never, appendSpeech: vi.fn() }));
    await waitFor(() => expect(hook.result.current.speech.availability).toBe('available'));
    await act(async () => hook.result.current.toggleCapture());
    let stopping!: Promise<void>;
    act(() => { stopping = hook.result.current.stopForReveal(); });
    hook.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(service.stop).toHaveBeenCalledOnce();
    await act(async () => { finishStop(); await stopping; });
  });
  it('组件离开时停止正在采集的麦克风', async () => {
    const service = { detect: vi.fn(async () => availableState), subscribeTranscript: vi.fn(() => vi.fn()), start: vi.fn(async () => undefined), stop: vi.fn(async () => ({ text: '', bindings: [] })) };
    const hook = renderHook(() => usePracticeSpeechSession({ service: service as never, appendSpeech: vi.fn() }));
    await waitFor(() => expect(hook.result.current.speech.availability).toBe('available'));
    await act(async () => hook.result.current.toggleCapture());
    hook.unmount();
    await waitFor(() => expect(service.stop).toHaveBeenCalledOnce());
  });
  it('启动尚未完成时重复开始不会创建第二个采集会话', async () => {
    let finishStart!: () => void;
    const service = { detect: vi.fn(async () => availableState), subscribeTranscript: vi.fn(() => vi.fn()), start: vi.fn(() => new Promise<void>(resolve => { finishStart = resolve; })), stop: vi.fn(async () => ({ text: '', bindings: [] })) };
    const { result } = renderHook(() => usePracticeSpeechSession({ service: service as never, appendSpeech: vi.fn() }));
    await waitFor(() => expect(result.current.speech.availability).toBe('available'));
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => { first = result.current.toggleCapture(); second = result.current.toggleCapture(); });
    expect(service.start).toHaveBeenCalledOnce();
    await act(async () => { finishStart(); await first; await second; });
  });
  it('启动尚未完成时揭晓答案，必须等待启动并停止采集', async () => {
    let finishStart!: () => void;
    const service = {
      detect: vi.fn(async () => availableState),
      subscribeTranscript: vi.fn(() => vi.fn()),
      start: vi.fn(() => new Promise<void>(resolve => { finishStart = resolve; })),
      stop: vi.fn(async () => ({ text: '', bindings: [] })),
    };
    const { result } = renderHook(() => usePracticeSpeechSession({ service: service as never, appendSpeech: vi.fn() }));
    await waitFor(() => expect(result.current.speech.availability).toBe('available'));
    let starting!: Promise<void>;
    act(() => { starting = result.current.toggleCapture(); });
    let stopping!: Promise<void>;
    act(() => { stopping = result.current.stopForReveal(); });
    expect(service.stop).not.toHaveBeenCalled();
    await act(async () => { finishStart(); await starting; await stopping; });
    expect(service.stop).toHaveBeenCalledOnce();
  });
  it('partial 只进入可见草稿，final 才写入 Attempt', async () => {
    let listener:
      | ((event: { kind: 'partial' | 'final'; text: string }) => void)
      | undefined;
    const appendSpeech = vi.fn(async () => undefined);
    const service = {
      detect: vi.fn(async () => availableState),
      subscribeTranscript: vi.fn(callback => {
        listener = callback;
        return vi.fn();
      }),
      selectDevice: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      submitBuffered: vi.fn(),
      clearBuffered: vi.fn(),
      previewBuffered: vi.fn(),
    };
    const { result } = renderHook(() =>
      usePracticeSpeechSession({ service: service as never, appendSpeech })
    );
    await waitFor(() => expect(result.current.speech.availability).toBe('available'));

    act(() => listener?.({ kind: 'partial', text: '实时临时草稿' }));
    expect(result.current.speech.partialTranscript).toBe('实时临时草稿');
    expect(appendSpeech).not.toHaveBeenCalled();

    await act(async () => {
      listener?.({ kind: 'final', text: '实时最终回答' });
    });
    await waitFor(() =>
      expect(appendSpeech).toHaveBeenCalledWith('实时最终回答', [])
    );
    expect(result.current.speech.partialTranscript).toBeUndefined();
  });

  it('累积模式自动提交时停止、识别、保存并恢复捕获', async () => {
    const bufferedState = {
      ...availableState,
      mode: 'buffered_submit' as const,
    };
    const appendSpeech = vi.fn(async () => undefined);
    const service = {
      detect: vi.fn(async () => bufferedState),
      subscribeTranscript: vi.fn(() => vi.fn()),
      selectDevice: vi.fn(),
      start: vi.fn(async () => undefined),
      stop: vi.fn(async () => ({ text: '', bindings: [] })),
      submitBuffered: vi.fn(async () => ({
        text: '自动提交后的回答',
        bindings: [{ segmentId: 'segment-1' }],
      })),
      clearBuffered: vi.fn(async () => undefined),
      previewBuffered: vi.fn(async () => undefined),
    };
    const { result } = renderHook(() =>
      usePracticeSpeechSession({ service: service as never, appendSpeech })
    );
    await waitFor(() => expect(result.current.speech.availability).toBe('available'));
    await act(async () => result.current.toggleCapture());
    await act(async () => result.current.autoSubmitBuffered());

    expect(service.stop).toHaveBeenCalledOnce();
    expect(service.submitBuffered).toHaveBeenCalledOnce();
    expect(appendSpeech).toHaveBeenCalledWith('自动提交后的回答', [
      { segmentId: 'segment-1' },
    ]);
    expect(service.start).toHaveBeenCalledTimes(2);
    expect(result.current.speech.captureStatus).toBe('capturing');
  });

  it('累积录音遥测交给共享 STT store 而不订阅复习专用 PCM', async () => {
    const service = {
      detect: vi.fn(async () => ({
        ...availableState,
        mode: 'buffered_submit' as const,
      })),
      subscribeTranscript: vi.fn(() => vi.fn()),
      subscribeCaptureAudio: vi.fn(() => vi.fn()),
      selectDevice: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      submitBuffered: vi.fn(),
      clearBuffered: vi.fn(),
      previewBuffered: vi.fn(),
    };
    const appendSpeech = vi.fn();
    const { result } = renderHook(() =>
      usePracticeSpeechSession({
        service: service as never,
        appendSpeech,
      })
    );
    await waitFor(() =>
      expect(result.current.speech.mode).toBe('buffered_submit')
    );

    expect(service.subscribeCaptureAudio).not.toHaveBeenCalled();
    expect('captureTelemetry' in result.current.speech).toBe(false);
  });
});

it('缺少设备与录音识别错误进入通知历史，同次重渲染不重复，检测恢复不发错误', async () => {
  const { getNotificationRuntime } = await import('renderer/application/runtime/bootstrap/notificationRuntime');
  const center = getNotificationRuntime().center; center.clear();
  const service = {
    detect: vi.fn(async () => ({...availableState, availability:'device_missing', captureStatus:'unavailable', devices:[], statusMessage:'未检测到可用输入设备'})),
    subscribeTranscript: vi.fn(() => vi.fn()), start: vi.fn(async () => { throw Error('private start'); }), submitBuffered: vi.fn(async () => {throw Error('private recognition');}),
  };
  const appendSpeech = vi.fn(async () => undefined);
  const hook = renderHook(() => usePracticeSpeechSession({service:service as never, appendSpeech}));
  await waitFor(() => expect(center.getState().history.some(item => item.reason === 'device_missing')).toBe(true));
  hook.rerender();
  expect(center.getState().history.find(item => item.reason === 'device_missing')?.occurrences).toBe(1);
  await act(async () => hook.result.current.detect());
  expect(center.getState().history.filter(item => item.reason === 'device_missing')).toHaveLength(1);
  await act(async () => hook.result.current.toggleCapture());
  await act(async () => hook.result.current.submitBuffered());
  expect(center.getState().history.map(item => item.reason)).toEqual(expect.arrayContaining(['stt_start_failed','stt_recognition_failed']));
  expect(center.getState().messages).toHaveLength(0);
  expect(JSON.stringify(center.getState().history)).not.toContain('private');
  hook.unmount(); center.clear();
});

it('回答保存回调更新不重复检测设备或刷同一条错误', async () => {
 const { getNotificationRuntime } = await import('renderer/application/runtime/bootstrap/notificationRuntime');
 const center = getNotificationRuntime().center; center.clear();
 const service = { detect: vi.fn(async () => ({...availableState, availability:'device_missing', captureStatus:'unavailable', devices:[]})), subscribeTranscript: vi.fn(() => vi.fn()) };
 const hook = renderHook<ReturnType<typeof usePracticeSpeechSession>, {appendSpeech: () => Promise<void>}>(({appendSpeech}) => usePracticeSpeechSession({service:service as never,appendSpeech}), {initialProps:{appendSpeech:vi.fn(async () => undefined)}});
 await waitFor(() => expect(service.detect).toHaveBeenCalledTimes(1));
 hook.rerender({appendSpeech:vi.fn(async () => undefined)});
 await act(async () => Promise.resolve());
 expect(service.detect).toHaveBeenCalledTimes(1);
 hook.unmount(); center.clear();
});

it('离开页面后的迟到设备检测不得污染下一页通知中心', async () => {
 const { getNotificationRuntime } = await import('renderer/application/runtime/bootstrap/notificationRuntime');
 const center = getNotificationRuntime().center; center.clear();
 let finish!: (value: unknown) => void;
 const service = { detect: vi.fn(() => new Promise(resolve => {finish=resolve;})), subscribeTranscript: vi.fn(() => vi.fn()) };
 const hook = renderHook(() => usePracticeSpeechSession({service:service as never,appendSpeech:vi.fn(async()=>undefined)}));
 hook.unmount();
 await act(async () => {finish({...availableState,availability:'device_missing',devices:[]});});
 expect(center.getState().history.filter(item => item.code === 'review_speech_issue')).toHaveLength(0);
 center.clear();
});
