// 复习语音 UI 只表达能力模式，不暴露当前识别供应商。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PracticeSpeechDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { PracticeSpeechControls } from '../PracticeSpeechControls';
import { PracticeAutoAnswerContext } from '../PracticeAutoAnswerContext';
import { __resetSttLevelTelemetryStoreForTests, publishSttLevelTelemetry } from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';

const sharedWaveform = vi.hoisted(() => ({
  cumulativeWaveform: [0.1],
  liveWaveform: [0.2],
  speechActivity: [true],
  stableWaveform: [false],
  pendingWaveform: [true],
}));

vi.mock(
  'renderer/features/interview/ui/pendingQuestionPanel/useSttWaveform',
  () => ({
    useSttWaveform: () => sharedWaveform,
  })
);

vi.mock(
  'renderer/features/interview/ui/pendingQuestionPanel/SttCapturePanel',
  () => ({
    SttCapturePanel: ({
      cumulativeWaveform,
      liveWaveform,
      pendingWaveform,
      speechActivity,
      stableWaveform,
      onClear,
      onPreviewPlayToggle,
    }: {
      cumulativeWaveform: number[];
      liveWaveform: number[];
      pendingWaveform: boolean[];
      speechActivity: boolean[];
      stableWaveform: boolean[];
      onClear: () => void;
      onPreviewPlayToggle: () => void;
    }) => (
      <div
        data-production-stt-capture-panel
        data-cumulative={cumulativeWaveform.join(',')}
        data-live={liveWaveform.join(',')}
        data-pending={pendingWaveform.join(',')}
        data-speech={speechActivity.join(',')}
        data-stable={stableWaveform.join(',')}
      >
        <button data-capture-clear onClick={onClear} type="button" />
        <button
          data-capture-preview
          onClick={onPreviewPlayToggle}
          type="button"
        />
      </div>
    ),
  })
);

const roots: ReturnType<typeof createRoot>[] = [];

const renderControls = (speech: PracticeSpeechDisplayModel) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const onSubmitBufferedAudio = vi.fn();
  const onRetryAvailability = vi.fn();
  const onClearBufferedAudio = vi.fn();
  const onPreviewBufferedAudio = vi.fn();
  const onAutoSubmitBufferedAudio = vi.fn();
  act(() =>
    root.render(
      <PracticeSpeechControls
        onRetryAvailability={onRetryAvailability}
        onClearBufferedAudio={onClearBufferedAudio}
        onPreviewBufferedAudio={onPreviewBufferedAudio}
        onAutoSubmitBufferedAudio={onAutoSubmitBufferedAudio}
        onSelectDevice={vi.fn()}
        onSubmitBufferedAudio={onSubmitBufferedAudio}
        onToggleCapture={vi.fn()}
        speech={speech}
      />
    )
  );
  return {
    container,
    onRetryAvailability,
    onSubmitBufferedAudio,
    onClearBufferedAudio,
    onPreviewBufferedAudio,
  };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  __resetSttLevelTelemetryStoreForTests();
  document.body.innerHTML = '';
});

describe('PracticeSpeechControls capability modes', () => {
  it('设备不可用时仍可悬浮设置，离开后关闭，检测期间显示忙碌状态', async () => {
    vi.useFakeTimers();
    try {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      roots.push(root);
      let finish!: () => void;
      const retry = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
      const speech = { availability: 'device_missing', mode: 'continuous_session', captureStatus: 'unavailable', recognitionStatus: 'idle', devices: [] } as PracticeSpeechDisplayModel;
      act(() => root.render(<PracticeAutoAnswerContext.Provider value={{enabled: false, setEnabled: vi.fn(), reading: false}}><PracticeSpeechControls speech={speech} onSelectDevice={vi.fn()} onToggleCapture={vi.fn()} onSubmitBufferedAudio={vi.fn()} onRetryAvailability={retry} /></PracticeAutoAnswerContext.Provider>));
      const trigger = container.querySelector<HTMLElement>('.practice-voice-settings-wrap')!;
      act(() => trigger.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
      const refresh = container.querySelector<HTMLButtonElement>('[aria-label="重新检测"]')!;
      expect(refresh).toBeTruthy();
      act(() => refresh.click());
      expect(refresh.getAttribute('aria-busy')).toBe('true');
      await act(async () => { finish(); await Promise.resolve(); });
      expect(refresh.getAttribute('aria-busy')).toBe('false');
      act(() => document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })));
      act(() => trigger.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })));
      act(() => trigger.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
      act(() => trigger.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })));
      act(() => vi.advanceTimersByTime(200));
      expect(container.querySelector('select')).toBeNull();
    } finally { vi.useRealTimers(); }
  });
  it('语音入口悬浮显示设备设置，操作后保持展开直到点击外部', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    const speech = { availability: 'available', mode: 'continuous_session', captureStatus: 'idle', recognitionStatus: 'idle', devices: [{ id: 'mic', label: '麦克风', selected: true }] } as PracticeSpeechDisplayModel;
    act(() => root.render(<PracticeAutoAnswerContext.Provider value={{enabled: false, setEnabled: vi.fn(), reading: false}}><PracticeSpeechControls speech={speech} onSelectDevice={vi.fn()} onToggleCapture={vi.fn()} onSubmitBufferedAudio={vi.fn()} onRetryAvailability={vi.fn()} /></PracticeAutoAnswerContext.Provider>));
    const button = container.querySelector<HTMLButtonElement>('[data-toggle-practice-capture]')!;
    expect(button.textContent).toBe('');
    act(() => button.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
    const select = container.querySelector('select')!;
    expect(select).toBeTruthy();
    const retry = container.querySelector<HTMLButtonElement>('[aria-label="重新检测"]')!;
    expect(retry).toBeTruthy();
    act(() => retry.click());
    expect(container.querySelector('select')).toBeTruthy();
    act(() => document.body.dispatchEvent(new MouseEvent('pointerdown', {bubbles: true})));
    expect(container.querySelector('select')).toBeNull();
    act(() => button.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true})));
    expect(container.querySelector('select')).toBeNull();
  });
  it('聆听时的五段电平根据真实输入变化，静音时回到静止基线', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    const speech = { availability: 'available', mode: 'continuous_session', captureStatus: 'capturing', recognitionStatus: 'idle', devices: [{ id: 'mic', label: '麦克风', selected: true }] } as PracticeSpeechDisplayModel;
    act(() => root.render(<PracticeAutoAnswerContext.Provider value={{enabled: false, setEnabled: vi.fn(), reading: false}}><PracticeSpeechControls speech={speech} onSelectDevice={vi.fn()} onToggleCapture={vi.fn()} onSubmitBufferedAudio={vi.fn()} onRetryAvailability={vi.fn()} /></PracticeAutoAnswerContext.Provider>));
    const stopButton = container.querySelector<HTMLButtonElement>('[data-toggle-practice-capture]')!;
    expect(stopButton.getAttribute('aria-label')).toBe('停止语音输入');
    expect(stopButton.querySelector('.practice-voice-stop-glyph')).not.toBeNull();
    const bars = Array.from(container.querySelectorAll<HTMLElement>('.practice-voice-level i'));
    expect(bars).toHaveLength(5);
    expect(bars.map(bar => bar.style.height)).toEqual(['3px', '3px', '3px', '3px', '3px']);
    act(() => publishSttLevelTelemetry({level: 1, bufferedSeconds: 1}));
    expect(parseFloat(bars[2].style.height)).toBeGreaterThan(parseFloat(bars[0].style.height));
    expect(parseFloat(bars[2].style.height)).toBeGreaterThan(3);
    act(() => publishSttLevelTelemetry({level: 0, bufferedSeconds: 0}));
    expect(bars.map(bar => bar.style.height)).toEqual(['3px', '3px', '3px', '3px', '3px']);
  });
  it('长时会话只显示实时转写能力，不展示 provider 名称', () => {
    const speech = {
      availability: 'available',
      mode: 'continuous_session',
      captureStatus: 'idle',
      recognitionStatus: 'idle',
      devices: [
        { id: 'device-1', label: 'MacBook Pro 麦克风', selected: true },
      ],
    } as unknown as PracticeSpeechDisplayModel;
    const { container } = renderControls(speech);

    expect(container.textContent).toContain('实时转写');
    expect(container.textContent).not.toContain('macOS');
    expect(container.textContent).not.toContain('腾讯');
  });

  it('累积录音停止后提供独立提交识别动作', () => {
    const speech = {
      availability: 'available',
      mode: 'buffered_submit',
      captureStatus: 'stopped',
      recognitionStatus: 'idle',
      accumulatedAudio: { segmentCount: 2, durationLabel: '01:24' },
      devices: [
        { id: 'device-1', label: '外接麦克风', selected: true },
      ],
    } as unknown as PracticeSpeechDisplayModel;
    const { container, onSubmitBufferedAudio } = renderControls(speech);

    expect(container.textContent).toContain('录音后识别');
    expect(container.textContent).toContain('2 段');
    expect(container.textContent).toContain('01:24');
    expect(
      container.querySelector('[data-production-stt-capture-panel]')
    ).not.toBeNull();
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-submit-practice-audio]')
        ?.click()
    );
    expect(onSubmitBufferedAudio).toHaveBeenCalledTimes(1);
  });

  it('捕获面板直接消费 pending 共享三轨波形结果', () => {
    const speech = {
      availability: 'available',
      mode: 'buffered_submit',
      captureStatus: 'capturing',
      recognitionStatus: 'idle',
      devices: [
        { id: 'device-1', label: '外接麦克风', selected: true },
      ],
    } as PracticeSpeechDisplayModel;
    const { container } = renderControls(speech);
    const panel = container.querySelector(
      '[data-production-stt-capture-panel]'
    );

    expect(panel?.getAttribute('data-cumulative')).toBe('0.1');
    expect(panel?.getAttribute('data-live')).toBe('0.2');
    expect(panel?.getAttribute('data-speech')).toBe('true');
    expect(panel?.getAttribute('data-stable')).toBe('false');
    expect(panel?.getAttribute('data-pending')).toBe('true');
  });

  it('连续模式不在语音控制区域重复展示临时转写', () => {
    const speech = {
      availability: 'available',
      mode: 'continuous_session',
      captureStatus: 'capturing',
      recognitionStatus: 'idle',
      partialTranscript: '正在实时识别的临时回答',
      devices: [
        { id: 'device-1', label: 'MacBook Pro 麦克风', selected: true },
      ],
    } as PracticeSpeechDisplayModel;
    const { container } = renderControls(speech);

    expect(container.textContent).not.toContain('正在实时识别的临时回答');
  });

  it('设备可用时也把刷新按钮直接放在设备下拉框之后', () => {
    const speech = {
      availability: 'available',
      mode: 'continuous_session',
      captureStatus: 'idle',
      recognitionStatus: 'idle',
      devices: [
        { id: 'native-mic', label: '原生麦克风', selected: true },
      ],
    } as PracticeSpeechDisplayModel;
    const { container, onRetryAvailability } = renderControls(speech);
    const select = container.querySelector('[data-practice-audio-device]');
    const retry = container.querySelector(
      '[data-retry-practice-speech-availability]'
    );

    expect(select?.parentElement?.nextElementSibling).toBe(retry);
    act(() => (retry as HTMLButtonElement | null)?.click());
    expect(onRetryAvailability).toHaveBeenCalledTimes(1);
  });

  it('设备缺失时仍保留紧凑刷新按钮', () => {
    const speech = {
      availability: 'device_missing',
      mode: 'buffered_submit',
      captureStatus: 'unavailable',
      recognitionStatus: 'idle',
      devices: [],
      statusMessage: '未检测到可用输入设备',
    } as unknown as PracticeSpeechDisplayModel;
    const { container, onRetryAvailability } = renderControls(speech);
    const select = container.querySelector('[data-practice-audio-device]');
    const retry = container.querySelector(
      '[data-retry-practice-speech-availability]'
    );

    expect(select?.parentElement?.nextElementSibling).toBe(retry);
    act(() => (retry as HTMLButtonElement | null)?.click());
    expect(onRetryAvailability).toHaveBeenCalledTimes(1);
  });
});
