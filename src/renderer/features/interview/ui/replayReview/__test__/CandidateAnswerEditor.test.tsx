// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import i18n from 'i18n';
import { CandidateAnswerEditor } from '../CandidateAnswerEditor';

type RenderResult = {
  container: HTMLDivElement;
  root: Root;
  onSave: ReturnType<typeof vi.fn>;
  rerender: (
    cardId: string,
    value?: string,
    partialTranscript?: string,
    layout?: 'standard' | 'practice'
  ) => void;
};

const mounted: RenderResult[] = [];

const renderEditor = (
  value = '',
  partialTranscript?: string,
  layout: 'standard' | 'practice' = 'practice'
): RenderResult => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const onSave = vi.fn();
  const rerender = (
    cardId: string,
    nextValue = '',
    nextPartialTranscript?: string,
    nextLayout = layout
  ) => {
    root.render(
      <CandidateAnswerEditor
        cardId={cardId}
        layout={nextLayout}
        partialTranscript={nextPartialTranscript}
        value={nextValue}
        onSave={onSave}
      />
    );
  };
  act(() => {
    rerender('card-1', value, partialTranscript);
  });
  const result = { container, root, onSave, rerender };
  mounted.push(result);
  return result;
};

afterEach(() => {
  for (const item of mounted.splice(0)) {
    act(() => item.root.unmount());
    item.container.remove();
  }
});

describe('CandidateAnswerEditor', () => {
  it('练习作答的保存状态和语音控制位于输入面板内', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => root.render(<CandidateAnswerEditor cardId="card-1" layout="practice" onSave={vi.fn()} audioEvidence={<button type="button">开始作答</button>} />));
    const surface = container.querySelector('[data-candidate-answer-surface]');
    expect(surface?.querySelector('[aria-live="polite"]')).not.toBeNull();
    expect(surface?.querySelector('button')?.textContent).toBe('开始作答');
    act(() => root.unmount());
  });
  it('普通复盘保留原生 textarea，不改变既有编辑器布局', () => {
    const { container } = renderEditor('现有回答', undefined, 'standard');

    expect(
      container.querySelector<HTMLTextAreaElement>(
        '[data-candidate-answer-input]'
      )?.value
    ).toBe('现有回答');
    expect(
      container.querySelector('[data-candidate-answer-surface]')
    ).toBeNull();
  });

  it('练习答题按确认的页面层级展示输入表面和草稿', () => {
    const { container } = renderEditor('正文', '实时草稿', 'practice');
    const input = container.querySelector('[data-candidate-answer-input]');

    expect(
      container.querySelector('[data-candidate-answer-variant="practice"]')
    ).not.toBeNull();
    expect(input?.closest('[data-candidate-answer-surface]')).not.toBeNull();
    expect(
      input?.querySelector('[data-practice-partial-transcript]')?.textContent
    ).toBe('实时草稿');
  });

  it('把实时转写作为输入区末尾的草稿，并在 final 到达后原位定稿', () => {
    const { container, rerender } = renderEditor(
      '已经说出的正文，',
      '正在识别的短语',
      'practice'
    );
    const input = container.querySelector('[data-candidate-answer-input]');
    const provisional = input?.querySelector(
      '[data-practice-partial-transcript]'
    );

    expect(input?.getAttribute('role')).toBe('textbox');
    expect(input?.textContent).toContain('已经说出的正文，');
    expect(provisional?.textContent).toBe('正在识别的短语');
    expect(
      container.querySelector('output[data-practice-partial-transcript]')
    ).toBeNull();

    act(() => {
      rerender('card-1', '已经说出的正文，正在识别的短语');
    });

    expect(input?.textContent).toBe('已经说出的正文，正在识别的短语');
    expect(
      input?.querySelector('[data-practice-partial-transcript]')
    ).toBeNull();
  });

  it('自动保存时排除输入区中的临时转写', () => {
    vi.useFakeTimers();
    const { container, onSave } = renderEditor(
      '已写正文',
      '临时语音草稿',
      'practice'
    );
    const input = container.querySelector<HTMLElement>(
      '[data-candidate-answer-input]'
    )!;

    act(() => {
      input.firstChild!.textContent = '手动补充后的正文';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => {
      vi.advanceTimersByTime(700);
    });

    expect(onSave).toHaveBeenCalledWith('card-1', '手动补充后的正文');
  });

  it('实时修订时保留刚编辑的正文并替换临时片段', () => {
    const { container, rerender } = renderEditor(
      '原有正文',
      '第一版识别',
      'practice'
    );
    const input = container.querySelector<HTMLElement>(
      '[data-candidate-answer-input]'
    )!;

    act(() => {
      input.firstChild!.textContent = '手动修改正文';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      rerender('card-1', '原有正文', '修订后的识别');
    });

    expect(input.firstChild?.textContent).toBe('手动修改正文');
    expect(
      input.querySelector('[data-practice-partial-transcript]')?.textContent
    ).toBe('修订后的识别');
  });

  it('语音定稿后把位于末尾的光标移到新正文末尾', () => {
    const { container, rerender } = renderEditor(
      '已写正文',
      '语音临时稿',
      'practice'
    );
    const input = container.querySelector<HTMLElement>(
      '[data-candidate-answer-input]'
    )!;
    const selection = window.getSelection()!;
    const range = document.createRange();
    input.focus();
    range.setStart(input.firstChild!, '已写正文'.length);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);

    act(() => {
      rerender('card-1', '已写正文语音临时稿');
    });

    expect(selection.focusNode).toBe(input.firstChild);
    expect(selection.focusOffset).toBe('已写正文语音临时稿'.length);
  });

  it('普通面试复盘保留原有的实际回答提示文案', () => {
    const { container } = renderEditor('', undefined, 'standard');
    const input = container.querySelector<HTMLTextAreaElement>(
      '[data-candidate-answer-input]'
    );

    expect(container.querySelector('h3')?.textContent).toBe(
      i18n.t('replayReview.candidateAnswer.title', { ns: 'interview' })
    );
    expect(input?.placeholder).toBe(
      i18n.t('replayReview.candidateAnswer.placeholder', { ns: 'interview' })
    );
  });

  it('does not add a divider above the actual-answer editor', () => {
    const { container } = renderEditor('', undefined, 'standard');
    const section = container.querySelector('section');
    const input = container.querySelector('textarea');

    expect(section?.classList.contains('border-t')).toBe(false);
    expect(section?.classList.contains('pt-3')).toBe(false);
    expect(section?.classList.contains('gap-2.5')).toBe(true);
    expect(input?.classList.contains('min-h-[120px]')).toBe(false);
    expect(input?.classList.contains('resize-y')).toBe(false);
    expect(input?.classList.contains('w-full')).toBe(true);
  });

  it('实际回答输入框随内容增高并在上限内滚动', () => {
    const { container } = renderEditor('一段实际回答', undefined, 'standard');
    const input = container.querySelector('[data-candidate-answer-input]');
    const stylesPath =
      'src/renderer/features/interview/ui/replayReview/CandidateAnswerEditor.css';
    const styles = existsSync(stylesPath)
      ? readFileSync(stylesPath, 'utf8')
      : '';

    expect(container.querySelector('[data-candidate-answer-editor]')).not.toBe(
      null
    );
    expect(input?.getAttribute('data-candidate-answer-input')).toBe('true');
    expect(input?.tagName).toBe('TEXTAREA');
    expect(styles).toMatch(/field-sizing:\s*content/);
    expect(styles).toMatch(/min-height:\s*2lh/);
    expect(styles).toMatch(/max-height:\s*18rem/);
    expect(styles).toMatch(/overflow-y:\s*auto/);
    expect(styles).toMatch(/resize:\s*none/);
  });

  it('实际回答输入框使用与同类控件一致的圆角', () => {
    const { container } = renderEditor('', undefined, 'standard');

    expect(
      container.querySelector('textarea')?.classList.contains('rounded-lg')
    ).toBe(true);
  });

  it('历史回答只读时禁止修改且不显示自动保存提示', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onSave = vi.fn();
    act(() => {
      root.render(
        <CandidateAnswerEditor
          cardId="card-history"
          layout="standard"
          onSave={onSave}
          readOnly
          value="历史回答不可修改"
        />
      );
    });
    mounted.push({ container, root, onSave, rerender: () => undefined });

    expect(
      container.querySelector<HTMLTextAreaElement>(
        '[data-candidate-answer-input]'
      )?.readOnly
    ).toBe(true);
    expect(container.textContent).toContain('历史回答不可修改');
    expect(container.textContent).not.toContain(
      i18n.t('replayReview.candidateAnswer.autoSave', { ns: 'interview' })
    );
  });

  it('把音频证据挂载在实际回答文本所属区域', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onSave = vi.fn();
    act(() => {
      root.render(
        <CandidateAnswerEditor
          audioEvidence={<div data-shared-answer-audio />}
          cardId="card-audio"
          onSave={onSave}
          value="带音频证据的回答"
        />
      );
    });
    mounted.push({
      container,
      root,
      onSave,
      rerender: () => undefined,
    });

    expect(container.querySelector('[data-shared-answer-audio]')).not.toBeNull();
    expect(container.textContent).toContain('带音频证据的回答');
  });

  it('debounces edits and saves only the latest candidate answer', () => {
    vi.useFakeTimers();
    const { container, onSave } = renderEditor();
    const input = container.querySelector<HTMLElement>(
      '[data-candidate-answer-input]'
    );
    expect(input).not.toBeNull();
    expect(
      container.querySelector('[data-review-save-answer]')
    ).toBeNull();
    expect(container.textContent).toContain(
      i18n.t('replayReview.candidateAnswer.autoSave', { ns: 'interview' })
    );
    expect(container.textContent).not.toContain(
      i18n.t('replayReview.candidateAnswer.saved', { ns: 'interview' })
    );

    act(() => {
      input!.textContent = '这是';
      input!.dispatchEvent(new Event('input', { bubbles: true }));
      input!.textContent = '这是我的实际回答';
      input!.dispatchEvent(new Event('input', { bubbles: true }));
    });

    act(() => {
      vi.advanceTimersByTime(699);
    });
    expect(onSave).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(onSave).toHaveBeenCalledWith('card-1', '这是我的实际回答');
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('立即上报内存草稿供揭晓动作在防抖保存前读取', () => {
    vi.useFakeTimers();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onSave = vi.fn();
    const onDraftChange = vi.fn();
    act(() => {
      root.render(
        <CandidateAnswerEditor
          cardId="card-current"
          layout="practice"
          onDraftChange={onDraftChange}
          onSave={onSave}
        />
      );
    });
    mounted.push({ container, root, onSave, rerender: () => undefined });

    const input = container.querySelector<HTMLElement>(
      '[data-candidate-answer-input]'
    )!;
    act(() => {
      input.textContent = '揭晓前刚输入的回答';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(onDraftChange).toHaveBeenCalledWith(
      'card-current',
      '揭晓前刚输入的回答'
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it('flushes an unsaved draft when the answer editor loses focus', () => {
    vi.useFakeTimers();
    const { container, onSave } = renderEditor();
    const input = container.querySelector<HTMLElement>(
      '[data-candidate-answer-input]'
    )!;

    act(() => {
      input.focus();
      input.textContent = '  保留首尾空格  ';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.blur();
    });

    expect(onSave).toHaveBeenCalledWith('card-1', '  保留首尾空格  ');
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('flushes the previous card before switching to the next card', () => {
    vi.useFakeTimers();
    const { container, onSave, rerender } = renderEditor('旧回答');
    const input = container.querySelector<HTMLElement>(
      '[data-candidate-answer-input]'
    )!;

    act(() => {
      input.textContent = '旧卡新草稿';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => {
      rerender('card-2', '新卡回答');
    });

    expect(onSave).toHaveBeenCalledWith('card-1', '旧卡新草稿');
    expect(
      container.querySelector('[data-candidate-answer-input]')?.textContent
    ).toBe('新卡回答');
  });

  it('flushes an unsaved draft when the page is about to be hidden', () => {
    vi.useFakeTimers();
    const { container, onSave } = renderEditor();
    const input = container.querySelector<HTMLElement>(
      '[data-candidate-answer-input]'
    )!;

    act(() => {
      input.textContent = '刷新前草稿';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(onSave).toHaveBeenCalledWith('card-1', '刷新前草稿');
  });
});
