// @vitest-environment jsdom
import * as React from 'react';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PendingQuestionPanel } from 'renderer/features/interview/ui';
import { PENDING_QUESTION_PANEL_TEXT } from '../pendingQuestionPanelText';
import { createRoot } from 'react-dom/client';
import {
  setupPendingQuestionPanelTestEnv,
  renderPanel,
  getTextarea,
  clickButton,
  findButtonByLabel,
  dispatchKey,
  flushEffects,
  setGlobalScrollHeight,
  changeTextareaValue,
} from './PendingQuestionPanel.test-utils';

setupPendingQuestionPanelTestEnv();

describe('PendingQuestionPanel', () => {
  it('发送边界失败时保留可重试问题', async () => {
    const onGetAnswer = vi.fn().mockResolvedValue(false);
    const { container } = renderPanel({
      pendingQuestion: { text: '保留这个问题', source: 'user', timestamp: 1 },
      onGetAnswer,
    });
    await act(async () => {
      clickButton(container, 'Send AI request');
      await Promise.resolve();
    });
    expect(getTextarea(container).value).toBe('');
    expect(container.querySelector('[data-testid="failed-pending-question"]')?.textContent).toContain('保留这个问题');
  });
  it('发送边界抛错时也保留可重试问题', async () => {
    const onGetAnswer = vi.fn().mockRejectedValue(new Error('offline'));
    const { container } = renderPanel({
      pendingQuestion: { text: '保留这个问题', source: 'user', timestamp: 1 }, onGetAnswer,
    });
    await act(async () => { clickButton(container, 'Send AI request'); await Promise.resolve(); });
    expect(getTextarea(container).value).toBe('');
    expect(container.querySelector('[data-testid="failed-pending-question"]')?.textContent).toContain('保留这个问题');
  });
  it('失败恢复时不覆盖等待期间新输入的问题', async () => {
    let finish: ((value: false) => void) | undefined;
    const onGetAnswer = vi.fn()
      .mockImplementationOnce(() => new Promise<false>(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(true);
    const { container } = renderPanel({
      pendingQuestion: { text: '旧问题', source: 'user', timestamp: 1 }, onGetAnswer,
      getSttSessionIdentity: () => 'stt-session-1',
    });
    await act(async () => { clickButton(container, 'Send AI request'); await Promise.resolve(); });
    const textarea = getTextarea(container);
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(textarea, '新问题');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { finish?.(false); await Promise.resolve(); });
    expect(getTextarea(container).value).toBe('新问题');
    expect(container.querySelector('[data-testid="failed-pending-question"]')?.textContent).toContain('旧问题');
    await act(async () => { clickButton(container, 'Retry previous question'); await Promise.resolve(); });
    const firstCall = onGetAnswer.mock.calls[0];
    expect(firstCall?.[2]).toEqual(expect.any(String));
    expect(firstCall?.[3]).toBe('stt-session-1');
    expect(onGetAnswer).toHaveBeenLastCalledWith('旧问题', undefined, firstCall?.[2], 'stt-session-1');
    expect(container.querySelector('[data-testid="failed-pending-question"]')).toBeNull();
    expect(getTextarea(container).value).toBe('新问题');
  });
  it('uses a first-question placeholder only when requested', () => {
    const { container } = renderPanel({ initialQuestion: true });
    const textarea = container.querySelector<HTMLTextAreaElement>(
      '[data-testid="pending-question-textarea"]'
    );

    expect(textarea?.placeholder).toBe('Enter or paste a question…');

    const regularPanel = renderPanel({});
    const regularTextarea = regularPanel.container.querySelector<HTMLTextAreaElement>(
      '[data-testid="pending-question-textarea"]'
    );
    expect(regularTextarea?.placeholder).not.toBe('Enter or paste a question…');
  });

  it('does not render the unary transcript overlay for a streaming session', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      partialTranscript: 'mock transcript 13',
      sttExecutionKind: 'streaming',
    } as React.ComponentProps<typeof PendingQuestionPanel>);

    expect(
      container.querySelector('[data-testid="pending-stt-panel"]')
    ).toBeNull();
  });

  it('auto-expands textarea based on content height', () => {
    setGlobalScrollHeight(80);
    const { container } = renderPanel({
      pendingQuestion: { text: 'hello', source: 'user', timestamp: 1 },
    });
    const textarea = getTextarea(container);
    changeTextareaValue(textarea, 'hello\nworld');
    expect(textarea.style.height).toBe('80px');
    expect(textarea.style.overflowY).toBe('hidden');
  });

  it('enables internal scrolling when height exceeds max', () => {
    setGlobalScrollHeight(240);
    const { container } = renderPanel({
      pendingQuestion: { text: 'start', source: 'user', timestamp: 1 },
    });
    const textarea = getTextarea(container);
    changeTextareaValue(textarea, 'a'.repeat(400));
    expect(textarea.style.height).toBe('200px');
    expect(textarea.style.overflowY).toBe('auto');
  });

  it('triggers AI request only when input is non-empty', () => {
    const onGetAnswer = vi.fn();
    const { container, root } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      onGetAnswer,
    });

    clickButton(container, 'Send AI request');
    expect(onGetAnswer).not.toHaveBeenCalled();

    act(() => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: {
            text: ' question ',
            source: 'user',
            timestamp: 2,
          },
          onGetAnswer,
        })
      );
    });
    clickButton(container, 'Send AI request');
    expect(onGetAnswer).toHaveBeenCalledWith('question', undefined, expect.any(String), null);
  });

  it('shows submitting state before asynchronous screenshot persistence completes', async () => {
    let resolveSessionId: ((value: string | null) => void) | undefined;
    const onEnsureSessionId = vi.fn(
      () =>
        new Promise<string | null>(resolve => {
          resolveSessionId = resolve;
        }),
    );
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      onEnsureSessionId,
      onCaptureScreenshot: vi.fn().mockResolvedValue({
        image: new Uint8Array([1, 2, 3]),
        format: 'image/png',
        width: 10,
        height: 10,
        source: 'region',
      }),
    });

    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    await act(async () => {
      screenshotButton?.click();
    });

    const sendButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="send-button"]',
    );
    act(() => {
      sendButton?.click();
    });

    expect(sendButton?.disabled).toBe(true);
    expect(sendButton?.dataset.submitting).toBe('true');

    await act(async () => {
      resolveSessionId?.('session-1');
    });
  });

  it('clears the draft and invokes the send boundary before async persistence', async () => {
    let resolveSessionId: ((value: string | null) => void) | undefined;
    const onEnsureSessionId = vi.fn(
      () =>
        new Promise<string | null>(resolve => {
          resolveSessionId = resolve;
        })
    );
    const onPrepareQuestionSend = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      onEnsureSessionId,
      onPrepareQuestionSend,
      onCaptureScreenshot: vi.fn().mockResolvedValue({
        image: new Uint8Array([1, 2, 3]),
        format: 'image/png',
        width: 10,
        height: 10,
        source: 'region',
      }),
    });

    clickButton(container, 'Screenshot');
    clickButton(container, 'Send AI request');

    expect(onPrepareQuestionSend).toHaveBeenCalledTimes(1);
    expect(getTextarea(container).value).toBe('');
    await act(async () => {
      resolveSessionId?.('session-1');
      await Promise.resolve();
    });
  });

  it('keeps send disabled while the replay submission pipeline is still running', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      submitInFlight: true,
    });

    const sendButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="send-button"]'
    );
    expect(sendButton?.disabled).toBe(true);
    expect(sendButton?.dataset.submitting).toBe('true');
  });

  it('renders pending toolbar with screenshot, STT, and AI request controls', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
    });

    const toolbar = container.querySelector(
      '[data-testid="pending-question-toolbar"]'
    );
    expect(toolbar).not.toBeNull();
    expect(toolbar?.className).not.toContain('border-t');

    expect(findButtonByLabel(container, 'Screenshot')).not.toBeNull();
    expect(findButtonByLabel(container, 'Start STT')).not.toBeNull();
    expect(findButtonByLabel(container, 'Send AI Request')).not.toBeNull();
  });

  it('uses transparent borderless textarea and circular toolbar controls', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
    });
    const textarea = container.querySelector(
      '[data-testid="pending-question-textarea"]'
    );
    const screenshotButton = findButtonByLabel(container, 'Screenshot');
    const sttButton = findButtonByLabel(container, 'Start STT');
    const sendButton = findButtonByLabel(container, 'Send AI Request');
    if (!textarea || !screenshotButton || !sttButton || !sendButton) {
      throw new Error('Pending editor controls not found');
    }

    expect(textarea.getAttribute('class')).toContain('bg-transparent');
    expect(textarea.getAttribute('class')).not.toContain('border');
    expect(screenshotButton.getAttribute('class')).toContain('bg-transparent');
    expect(screenshotButton.getAttribute('class')).toContain('rounded-full');
    expect(sttButton.getAttribute('class')).toContain('bg-transparent');
    expect(sttButton.getAttribute('class')).toContain('rounded-full');
    expect(sendButton.getAttribute('class')).toContain('rounded-full');
    expect(sendButton.getAttribute('class')).toContain('bg-[var(--ui-action)]');
    expect(sendButton.getAttribute('class')).toContain('text-[color:var(--ui-action-foreground)]');
  });

  it('renders disabled AI send with gray circular background', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '   ', source: 'user', timestamp: 1 },
      sttState: 'idle',
    });
    const sendButton = findButtonByLabel(container, 'Send AI Request');
    if (!sendButton) {
      throw new Error('Send AI button not found');
    }
    expect(sendButton.getAttribute('class')).toContain('rounded-full');
    expect(sendButton.getAttribute('class')).toContain('bg-[var(--ui-surface-raised)]');
  });

  it('dispatches STT start and stop from pending toolbar button', () => {
    const onToggleStt = vi.fn();
    const { container, root } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      onToggleStt,
    });

    const startButton = findButtonByLabel(container, 'Start STT');
    if (!startButton) {
      throw new Error('Pending STT start button not found');
    }
    act(() => {
      startButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onToggleStt).toHaveBeenCalledTimes(1);

    act(() => {
      root.render(
        React.createElement(PendingQuestionPanel, {
          pendingQuestion: {
            text: 'question',
            source: 'user',
            timestamp: 2,
          },
          sttState: 'capturing',
          onToggleStt,
        })
      );
    });
    const stopButton = findButtonByLabel(container, 'Stop STT');
    if (!stopButton) {
      throw new Error('Pending STT stop button not found');
    }
    const stopClassName = stopButton.getAttribute('class') ?? '';
    expect(stopClassName).toContain('bg-[var(--ui-action)]');
    expect(stopClassName).toContain('text-[color:var(--ui-action-foreground)]');
    expect(stopClassName).toContain('h-8');
    expect(stopClassName).toContain('w-8');
    expect(stopClassName).toContain('rounded-full');
    const stopGlyph = stopButton.querySelector(
      '[data-testid="pending-stt-stop-glyph"]'
    );
    expect(stopGlyph).not.toBeNull();
    expect(stopGlyph?.getAttribute('class')).toContain('bg-[var(--ui-action-foreground)]');
    act(() => {
      stopButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onToggleStt).toHaveBeenCalledTimes(2);
  });

  it('启动中的 STT 按钮仍可取消，停止中的按钮才暂时禁用', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      sttOperation: 'starting',
      onToggleStt: vi.fn(),
    });

    const sttButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="stt-button"]'
    );
    expect(sttButton?.disabled).toBe(false);
    expect(sttButton?.getAttribute('aria-label')).toBe('Stop STT');
    expect(sttButton?.dataset.operation).toBe('starting');
    expect(
      sttButton?.querySelector('[data-testid="pending-stt-operation-glyph"]')
    ).not.toBeNull();

    act(() => {
      sttButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const stopping = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttOperation: 'stopping',
      onToggleStt: vi.fn(),
    });
    const stoppingButton = stopping.container.querySelector<HTMLButtonElement>(
      '[data-testid="stt-button"]'
    );
    expect(stoppingButton?.disabled).toBe(true);
  });

  it('arms local audio capture separately from the remote STT device', () => {
    const onLocalAudioCaptureEnabledChange = vi.fn();
    const onLocalAudioDeviceChange = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      localAudioCaptureEnabled: false,
      localAudioDeviceId: null,
      remoteAudioDeviceId: 'remote-device',
      localAudioDevices: [
        { deviceId: 'remote-device', label: 'Remote mic' },
        { deviceId: 'local-device', label: 'Local mic' },
      ],
      onLocalAudioCaptureEnabledChange,
      onLocalAudioDeviceChange,
    });

    const toggle = container.querySelector(
      '[data-testid="local-audio-capture-toggle"]'
    ) as HTMLButtonElement | null;
    expect(toggle).not.toBeNull();
    act(() => {
      toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onLocalAudioCaptureEnabledChange).toHaveBeenCalledWith(true);

    // 自定义下拉：点击触发器展开，remote 设备被过滤，选中本地设备。
    const trigger = document.body.querySelector(
      '[data-testid="local-audio-device-select"]'
    ) as HTMLButtonElement | null;
    expect(trigger).not.toBeNull();
    act(() => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(
      document.body.querySelector('[data-device-option="remote-device"]')
    ).toBeNull();
    const localOption = document.body.querySelector<HTMLButtonElement>(
      '[data-device-option="local-device"]'
    );
    expect(localOption).not.toBeNull();

    act(() => {
      localOption?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onLocalAudioDeviceChange).toHaveBeenCalledWith('local-device');
  });

  it('shows local audio capture runtime status without hiding remote capture panel', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttExecutionKind: 'unary',
      localAudioCaptureEnabled: true,
      localAudioDeviceId: 'local-device',
      remoteAudioDeviceId: 'remote-device',
      localAudioDevices: [
        { deviceId: 'remote-device', label: 'Remote mic' },
        { deviceId: 'local-device', label: 'Local mic' },
      ],
    });

    expect(
      container.querySelector('[data-testid="local-audio-capture-status"]')
        ?.textContent
    ).toContain(PENDING_QUESTION_PANEL_TEXT.actions.localAudioCapturing);
    expect(
      container.querySelector('[data-testid="pending-stt-capture-panel"]')
    ).not.toBeNull();
  });

  it('shows detected local audio input status while capturing', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttExecutionKind: 'unary',
      localAudioCaptureEnabled: true,
      localAudioInputDetected: true,
      localAudioDeviceId: 'local-device',
      remoteAudioDeviceId: 'remote-device',
      localAudioDevices: [
        { deviceId: 'remote-device', label: 'Remote mic' },
        { deviceId: 'local-device', label: 'Local mic' },
      ],
    });

    expect(
      container.querySelector('[data-testid="local-audio-capture-status"]')
        ?.textContent
    ).toContain(PENDING_QUESTION_PANEL_TEXT.actions.localAudioInputDetected);
  });

  it('triggers AI request on command enter', () => {
    const onGetAnswer = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'hello', source: 'user', timestamp: 1 },
      onGetAnswer,
    });

    const textarea = getTextarea(container);
    act(() => {
      textarea.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          metaKey: true,
          bubbles: true,
        })
      );
    });

    expect(onGetAnswer).toHaveBeenCalledWith('hello', undefined, expect.any(String), null);
    expect(textarea.value).toBe('');
  });

  it('clears the visible draft after button submit', () => {
    const onGetAnswer = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'hello', source: 'user', timestamp: 1 },
      onGetAnswer,
    });

    clickButton(container, 'Send AI request');

    expect(onGetAnswer).toHaveBeenCalledWith('hello', undefined, expect.any(String), null);
    expect(getTextarea(container).value).toBe('');
  });

  it('uses the same submit path for keyboard submit and button without restoring stale draft on blur', () => {
    const onGetAnswer = vi.fn();
    const onChange = vi.fn();

    const { container } = renderPanel({
      pendingQuestion: { text: 'hello', source: 'user', timestamp: 1 },
      onGetAnswer,
      onChange,
    });

    const textarea = getTextarea(container);
    act(() => {
      textarea.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          metaKey: true,
          bubbles: true,
        })
      );
    });
    act(() => {
      textarea.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    });

    expect(onGetAnswer).toHaveBeenCalledWith('hello', undefined, expect.any(String), null);
    expect(textarea.value).toBe('');
    expect(onChange).not.toHaveBeenCalledWith('hello');
  });

  it('marks shortcut submit context enabled when only STT buffered audio can be sent', async () => {
    const setContext = vi.fn().mockResolvedValue(undefined);
    window.App.shortcut.setContext = setContext;

    renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      sttWindowBufferedSec: 8,
    });
    await flushEffects();

    expect(setContext).toHaveBeenCalledWith({
      canSubmitPendingQuestion: true,
    });
  });

  it('renders capture panel as extension within the same pending card', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'capturing',
      sttAudioLevel: 0.7,
      sttWindowBufferedSec: 20,
      sttWindowDurationSec: 60,
    });
    const card = container.querySelector('[data-testid="pending-question-card"]');
    const editor = container.querySelector('[data-testid="pending-question-editor"]');
    const capture = container.querySelector('[data-testid="pending-stt-capture-panel"]');
    if (!card || !editor || !capture) {
      throw new Error('Pending card, editor, or capture panel not found');
    }
    expect(card.contains(editor)).toBe(true);
    expect(card.contains(capture)).toBe(true);
    const captureWrapper = capture.parentElement;
    expect(captureWrapper?.getAttribute('class')).toContain('pb-0.5');
  });

  it('only renders the audio capture panel for unary STT', () => {
    const renderCapturePanel = (
      /** 中文：用于验证不同 STT 执行形态展示边界的测试参数。 */
      sttExecutionKind: React.ComponentProps<typeof PendingQuestionPanel>['sttExecutionKind']
    ) =>
      renderPanel({
        pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
        sttState: 'capturing',
        sttExecutionKind,
        sttAudioLevel: 0.7,
        sttWindowBufferedSec: 20,
        sttWindowDurationSec: 60,
      }).container;

    expect(
      renderCapturePanel('unary').querySelector(
        '[data-testid="pending-stt-capture-panel"]'
      )
    ).not.toBeNull();
    expect(
      renderCapturePanel('local_session').querySelector(
        '[data-testid="pending-stt-capture-panel"]'
      )
    ).toBeNull();
    expect(
      renderCapturePanel('streaming').querySelector(
        '[data-testid="pending-stt-capture-panel"]'
      )
    ).toBeNull();
  });

  it('skips onResetTranscript when clearing text without STT transcript', () => {
    const onResetTranscript = vi.fn();
    const { container } = renderPanel({
      pendingQuestion: { text: 'hello', source: 'user', timestamp: 1 },
      sttState: 'idle',
      onResetTranscript,
    });

    clickButton(container, 'Clear');

    expect(onResetTranscript).not.toHaveBeenCalled();
  });

  it('applies custom-scrollbar minimal classes to textarea', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'hello', source: 'user', timestamp: 1 },
    });
    const textarea = getTextarea(container);
    const className = textarea.getAttribute('class') ?? '';
    expect(className).toContain('custom-scrollbar');
    expect(className).toContain('minimal');
  });

  it('shows mic level indicator at panel head while transcript-only provider captures', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      sttExecutionKind: 'local_session',
      sttAudioLevel: 0.8,
    });
    const indicator = container.querySelector<HTMLElement>(
      '[data-testid="stt-mic-level-indicator"]'
    );
    expect(indicator).not.toBeNull();
    // 电平透传：条高由声音数据驱动。
    expect(indicator?.getAttribute('data-stt-level')).toBe('0.80');
    expect(indicator?.getAttribute('aria-label')).toBeTruthy();
    // 位置合同：位于 pending 区开头，而非工具栏（stt 停止按钮旁）。
    expect(
      container.querySelector(
        '[data-testid="pending-question-toolbar"] [data-testid="stt-mic-level-indicator"]'
      )
    ).toBeNull();
  });

  it('keeps a single listening label while partial text streams in', () => {
    const listening = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'capturing',
      sttExecutionKind: 'local_session',
    });
    const listeningLabel = listening.container
      .querySelector('[data-testid="stt-mic-level-indicator"]')
      ?.getAttribute('aria-label');

    const streaming = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 2 },
      sttState: 'capturing',
      sttExecutionKind: 'local_session',
      partialTranscript: '请介绍一下你的项目经历',
    });
    const streamingLabel = streaming.container
      .querySelector('[data-testid="stt-mic-level-indicator"]')
      ?.getAttribute('aria-label');

    // 实时 STT：收音与转写同时发生，不存在独立"转写中"状态，
    // partial 流入期间标签保持"正在聆听"不变。
    expect(listeningLabel).toBeTruthy();
    expect(streamingLabel).toBe(listeningLabel);
  });

  it('hides mic indicator when idle or when capture panel provider is active', () => {
    const idle = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 1 },
      sttState: 'idle',
      sttExecutionKind: 'local_session',
    });
    expect(
      idle.container.querySelector('[data-testid="stt-mic-level-indicator"]')
    ).toBeNull();

    const tencent = renderPanel({
      pendingQuestion: { text: '', source: 'stt', timestamp: 2 },
      sttState: 'capturing',
      sttExecutionKind: 'unary',
      sttWindowBufferedSec: 12,
    });
    expect(
      tencent.container.querySelector(
        '[data-testid="stt-mic-level-indicator"]'
      )
    ).toBeNull();
  });

  it('forces local audio panel and device dropdown open via controlled props', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: '', source: 'user', timestamp: 1 },
      sttState: 'idle',
      localAudioPanelOpen: true,
      localAudioDeviceSelectOpen: true,
      remoteAudioDeviceId: 'remote-device',
      localAudioDevices: [
        { deviceId: 'remote-device', label: 'Remote mic' },
        { deviceId: 'local-device', label: 'Local mic' },
      ],
    });
    // 无需 hover/点击：受控展开后选项直接可见，供整页定格 story/宣传片使用。
    expect(
      document.body.querySelector('[data-device-option="local-device"]')
    ).not.toBeNull();
  });

  it('uses neutral layered palette for pending card shell', () => {
    const { container } = renderPanel({
      pendingQuestion: { text: 'Draft', source: 'user', timestamp: 1 },
      sttState: 'idle',
    });
    const card = container.querySelector('[data-testid="pending-question-card"]');
    if (!card) {
      throw new Error('Pending card not found');
    }
    const className = card.getAttribute('class') ?? '';
    expect(className).toContain('bg-[var(--ui-surface-card)]');
    expect(className).toContain('border-[var(--ui-border)]');
    expect(className).not.toContain('slate');
  });
});
