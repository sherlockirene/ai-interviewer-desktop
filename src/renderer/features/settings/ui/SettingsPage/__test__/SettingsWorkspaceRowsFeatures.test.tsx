// @vitest-environment jsdom
// 中文：直接渲染 Story 的正式页面，锁住已有功能与演示动作闭环。
import { fireEvent, render, screen, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import rows, { Memory, Voice } from '../__storybooks__/SettingsWorkspaceRowsPreview.stories';
import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';

afterEach(cleanup);

it('正式入口默认启用两页渐进展示，不依赖预览开关且其他分类不带紧凑样式', () => {
  const page = show(Voice.args!);
  expect(document.querySelector('main.settings-compact-rows')).not.toBeNull();
  expect(screen.getByText(SETTINGS_PAGE_TEXT.progressive.professionalHeading, { selector: 'summary' })).toBeDefined();
  fireEvent.click(screen.getByTestId('settings-section-nav-knowledge-base'));
  expect(screen.queryByTestId('memory-capacity-summary')).toBeNull();
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  expect(input.multiple).toBe(true);
  fireEvent.change(input, { target: { files: [new File(['notes'], 'notes.md')] } });
  expect(screen.getByTestId('knowledge-base-import-dropzone')).toBeDefined();
  fireEvent.click(screen.getByTestId('settings-section-nav-general'));
  expect(document.querySelector('main.settings-compact-rows')).toBeNull();
  page.unmount();
});

/** 中文：复用 Storybook 实际 render，不另造页面或字段。 */
function show(args: Record<string, unknown>) {
  const Render = rows.render as unknown as React.ComponentType<Record<string, unknown>>;
  return render(<MemoryRouter><Render {...rows.args} {...args} /></MemoryRouter>);
}

it('知识库列表保留改名、检索、删除与导入的状态更新', () => {
  show(Memory.args!);
  const base = screen.getByTestId('knowledge-base-row-preview-notes');
  fireEvent.click(within(base).getByRole('button', { name: /Rename|编辑/ }));
  fireEvent.change(within(base).getByTestId('knowledge-base-name-input'), { target: { value: '新名称' } });
  fireEvent.keyDown(within(base).getByTestId('knowledge-base-name-input'), { key: 'Enter' });
  expect(within(base).getByText('新名称')).toBeDefined();
  const enabled = within(base).getByTestId('knowledge-base-search-checkbox') as HTMLInputElement;
  fireEvent.click(enabled);
  expect(enabled.checked).toBe(false);
  fireEvent.click(within(base).getByTestId('knowledge-base-delete-preview-notes'));
  fireEvent.click(screen.getByTestId('knowledge-source-confirm-delete'));
  expect(screen.queryByTestId('knowledge-base-row-preview-notes')).toBeNull();
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [new File(['仅演示'], 'notes.txt', { type: 'text/plain' })] } });
  expect(screen.queryByTestId('knowledge-base-row-preview-import-1')).toBeNull();
  expect(screen.getByTestId('knowledge-base-import-dropzone')).toBeDefined();
});

it('默认知识库保留禁止改名删除规则', () => {
  show(Memory.args!);
  const base = screen.getByTestId('knowledge-base-row-preview-default');
  expect(within(base).queryByRole('button', { name: /Rename|编辑/ })).toBeNull();
  expect((within(base).getByTestId('knowledge-base-delete-preview-default') as HTMLButtonElement).disabled).toBe(true);
});

it('近期记忆数量沿正式回调更新，系统提示词始终展开并可编辑', () => {
  show(Memory.args!);
  const count = screen.getByLabelText(
    SETTINGS_PAGE_TEXT.advanced.memory.shortTermCountLabel
  ) as HTMLInputElement;
  fireEvent.change(count, { target: { value: '5' } });
  expect(count.value).toBe('5');
  const prompt = screen.getByPlaceholderText(SETTINGS_PAGE_TEXT.prompt.placeholder);
  expect(prompt.closest('details')).toBeNull();
  fireEvent.change(prompt, { target: { value: '新提示词' } });
  expect(screen.getByDisplayValue('新提示词')).toBeDefined();
});

it('系统提示词复用正文预览的自动高度编辑区、缩放与全屏富文本编辑', () => {
  show(Memory.args!);
  const prompt = screen.getByPlaceholderText(
    SETTINGS_PAGE_TEXT.prompt.placeholder
  ) as HTMLTextAreaElement;
  const editorCard = screen.getByTestId('settings-system-prompt-card');

  expect(prompt.dataset.richTextInlineEditor).toBe('');
  expect(prompt.style.resize).toBe('vertical');
  expect(Number.parseFloat(prompt.style.height)).toBeGreaterThan(0);
  expect(document.querySelectorAll('[data-rich-text-editor-shell]')).toHaveLength(1);
  expect(editorCard.querySelectorAll('[data-rich-text-editor-shell]')).toHaveLength(0);
  expect(
    editorCard.closest('[data-settings-section-frame="prompt"]')?.getAttribute('data-appearance')
  ).toBe('plain');
  expect(editorCard.querySelector('label[for="settings-system-prompt"]')).toBeNull();
  expect(prompt.getAttribute('aria-label')).toBe(SETTINGS_PAGE_TEXT.prompt.heading);
  expect(screen.queryByText(SETTINGS_PAGE_TEXT.prompt.heading, { selector: 'summary' })).toBeNull();

  fireEvent.click(
    screen.getByRole('button', { name: SETTINGS_PAGE_TEXT.prompt.fullscreen })
  );
  expect(screen.getByRole('textbox', { name: /富文本正文|Rich text/ })).toBeDefined();
  expect(screen.getByRole('button', { name: /保存正文|Save text/ })).toBeDefined();
});

it('系统提示词编辑区内容少时收紧，用户拖高后保留手动高度', () => {
  show(Memory.args!);
  const prompt = screen.getByPlaceholderText(
    SETTINGS_PAGE_TEXT.prompt.placeholder
  ) as HTMLTextAreaElement;
  let measuredContentHeight = 88;
  Object.defineProperty(prompt, 'scrollHeight', {
    configurable: true,
    get: () => measuredContentHeight,
  });
  fireEvent.change(prompt, { target: { value: '多行系统提示词' } });
  expect(prompt.style.height).toBe('88px');
  measuredContentHeight = 52;
  fireEvent.change(prompt, { target: { value: '短提示词' } });

  Object.defineProperty(prompt, 'getBoundingClientRect', {
    configurable: true,
    value: () => {
      const height = Number.parseFloat(prompt.style.height) || 52;
      return {
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 600,
        bottom: height,
        width: 600,
        height,
        toJSON: () => ({}),
      };
    },
  });

  expect(prompt.style.height).toBe('52px');
  fireEvent.pointerDown(prompt, { clientX: 599, clientY: 51 });
  prompt.style.height = '180px';
  fireEvent.pointerUp(window);
  fireEvent.change(prompt, { target: { value: '拖动后仍保留高度' } });

  expect(prompt.style.height).toBe('180px');
});

it('一句话模式保留全部正式调优参数和重置操作', () => {
  show({ ...Voice.args, sttSessionMode: 'sentence_window_commit' });
  fireEvent.click(screen.getByText(SETTINGS_PAGE_TEXT.progressive.professionalHeading, { selector: 'summary' }));
  const text = { ...SETTINGS_PAGE_TEXT.advanced, ...SETTINGS_PAGE_TEXT.progressive.voiceLabels };
  for (const label of [text.sentenceWindowLabel, text.sentenceMinSpeechMsLabel, text.vadEngineLabel, text.sttTuningLabels.preRollMs, text.sttTuningLabels.hangoverMs, text.sttTuningLabels.mergeGapMs, text.sttTuningLabels.refineSliceSec, text.sttTuningLabels.maxQueuePending, text.sttTuningLabels.sendRefineWaitMs, text.timeoutLabel]) {
    expect(screen.getByLabelText(label)).toBeDefined();
  }
  const window = screen.getByLabelText(text.sentenceWindowLabel) as HTMLInputElement;
  fireEvent.change(window, { target: { value: '25' } });
  expect(window.value).toBe('25');
  expect(screen.getByRole('button', { name: text.sttTuningPreset.resetStageButtons.capture })).toBeDefined();
  expect(screen.getByRole('button', { name: text.sttTuningResetButton })).toBeDefined();
});

it('语音首屏保留预设和常用设置，专业字段单层展开且修改后折叠不丢失', () => {
  show(Voice.args!);
  const tuning = screen.getByText(SETTINGS_PAGE_TEXT.progressive.professionalHeading, { selector: 'summary' }).parentElement as HTMLDetailsElement;
  expect(tuning.open).toBe(false);
  expect(screen.getByRole('button', { name: SETTINGS_PAGE_TEXT.advanced.sttTuningPreset.options.balanced })).toBeDefined();
  expect(screen.getByLabelText(SETTINGS_PAGE_TEXT.progressive.voiceLabels.silenceLabel)).toBeDefined();
  fireEvent.click(tuning.querySelector('summary')!);
  // 中文：jsdom 不执行 summary 的浏览器默认行为，显式模拟展开，不替代控件回调。
  tuning.open = true;
  const preRoll = screen.getByLabelText(SETTINGS_PAGE_TEXT.advanced.sttTuningLabels.preRollMs) as HTMLInputElement;
  fireEvent.change(preRoll, { target: { value: '300' } });
  tuning.open = false;
  tuning.open = true;
  expect(preRoll.value).toBe('300');
  expect(tuning.querySelectorAll('details').length).toBe(0);
});

it('记忆首屏开关、常显容量参数和提示词都直接可达', () => {
  show(Memory.args!);
  expect(screen.queryByRole('heading', { name: 'Memory' })).toBeNull();
  expect(screen.queryByRole('heading', { name: /^(行为设置|Behavior Settings)$/ })).toBeNull();
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['notes'], 'notes.md')] } });
  expect(screen.getByTestId('knowledge-base-import-dropzone')).toBeDefined();
  expect(screen.getByTestId('behavior-long-term-memory-toggle')).toBeDefined();
  expect(screen.queryByTestId('memory-capacity-summary')).toBeNull();
  expect(
    screen.getByLabelText(SETTINGS_PAGE_TEXT.advanced.memory.shortTermCountLabel)
  ).toBeDefined();
  expect(
    screen.getByLabelText(SETTINGS_PAGE_TEXT.advanced.memory.longTermTopKLabel)
  ).toBeDefined();
  expect(screen.queryByText(SETTINGS_PAGE_TEXT.prompt.heading, { selector: 'summary' })).toBeNull();
  expect(
    screen.getByPlaceholderText(SETTINGS_PAGE_TEXT.prompt.placeholder)
  ).toBeDefined();
});

it('持续识别遵守原显示条件，不展示一句话专用参数', () => {
  show({ ...Voice.args, sttSessionMode: 'continuous_stream' });
  const text = SETTINGS_PAGE_TEXT.advanced;
  expect(screen.getByLabelText(text.minCharsLabel)).toBeDefined();
  expect(screen.queryByLabelText(text.sentenceWindowLabel)).toBeNull();
});

it('空知识库给出导入指引，模型不匹配保留禁用检索与移除入口', () => {
  const page = show({ ...Memory.args, knowledgeBases: [] });
  expect(screen.getByTestId('knowledge-base-empty').textContent).toBeTruthy();
  page.unmount();
  show({
    ...Memory.args,
    knowledgeBases: [{ ...rows.args!.knowledgeBases![1], isMismatched: true, mismatchProviderLabel: 'DashScope' }],
  });
  expect((screen.getByTestId('knowledge-base-search-checkbox') as HTMLInputElement).disabled).toBe(true);
  expect((screen.getByTestId('knowledge-base-delete-preview-notes') as HTMLButtonElement).disabled).toBe(false);
});

it('记忆容量控件常显并紧随自动发送选项', () => {
  const page = show(Memory.args!);
  const memoryCard = document.querySelector(
    '[data-settings-module-card="memory"]'
  ) as HTMLElement;
  const toggles = within(memoryCard).getAllByRole('checkbox');
  const autoSendToggle = toggles[toggles.length - 1];
  const capacityControls = [
    screen.getByLabelText(SETTINGS_PAGE_TEXT.advanced.memory.shortTermCountLabel),
    screen.getByLabelText(SETTINGS_PAGE_TEXT.advanced.memory.longTermTopKLabel),
  ];

  expect(screen.queryByTestId('memory-capacity-summary')).toBeNull();
  expect(autoSendToggle.compareDocumentPosition(capacityControls[0]) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  expect(capacityControls[0].compareDocumentPosition(capacityControls[1]) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  expect((capacityControls[0] as HTMLInputElement).max).toBe('30');
  expect((capacityControls[1] as HTMLInputElement).max).toBe('10');
  expect(capacityControls[0].closest('[data-input-width="two-digits"]')).not.toBeNull();
  expect(capacityControls[1].closest('[data-input-width="two-digits"]')).not.toBeNull();
  const shortTermHelper =
    SETTINGS_PAGE_TEXT.advanced.memory.shortTermCountHelper;
  const longTermHelper = SETTINGS_PAGE_TEXT.advanced.memory.longTermTopKHelper;
  expect(shortTermHelper).toContain('30');
  expect(shortTermHelper).toMatch(/context|上下文/i);
  expect(shortTermHelper).not.toMatch(/回看|look back/i);
  expect(longTermHelper).toContain('10');
  expect(screen.getByText(shortTermHelper)).toBeDefined();
  expect(screen.getByText(longTermHelper)).toBeDefined();
  page.unmount();
  show(Voice.args!);
  fireEvent.click(screen.getByRole('button', { name: SETTINGS_PAGE_TEXT.advanced.sttTuningPreset.options['noisy-room'] }));
  expect(screen.getByTestId('stt-tuning-summary').textContent).toContain(SETTINGS_PAGE_TEXT.advanced.sttTuningPreset.options['noisy-room']);
});

it('知识资料按行展示，名称编辑保留可访问标签', () => {
  show(Memory.args!);
  expect(screen.getAllByTestId(/^knowledge-base-row-/)).toHaveLength(2);
  fireEvent.click(within(screen.getByTestId('knowledge-base-row-preview-notes')).getByRole('button', { name: /Rename|编辑/ }));
  expect(within(screen.getByTestId('knowledge-base-row-preview-notes')).getByLabelText(SETTINGS_PAGE_TEXT.knowledgeBase.nameLabel)).toBeDefined();
  expect(screen.getAllByTestId('knowledge-base-search-checkbox')).toHaveLength(2);
});

it('常用语音设置使用可理解的名称并保留毫秒与秒单位', () => {
  show(Voice.args!);
  expect(screen.getByLabelText('Pause before submitting (ms)')).toBeDefined();
  expect(screen.getByLabelText('Maximum audio segment (seconds)')).toBeDefined();
});
