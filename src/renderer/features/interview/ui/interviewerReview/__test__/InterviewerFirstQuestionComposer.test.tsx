// @vitest-environment jsdom
// 首题编辑器交互测试，锁定单卡编辑布局和键盘生成路径。

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InterviewerFirstQuestionComposer } from '../InterviewerFirstQuestionComposer';

const roots: Array<ReturnType<typeof createRoot>> = [];

const text = {
  title: '创建第一道题',
  contextHint: '自动结合可用上下文。',
  directionLabel: '想重点考察什么？',
  directionPlaceholder: '例如：系统设计',
  generate: '生成第一题',
  generating: '生成中',
  errorPrefix: '无法生成',
};

const renderComposer = (onGenerate = vi.fn()) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(
      <InterviewerFirstQuestionComposer
        status="idle"
        text={text}
        onGenerate={onGenerate}
      />
    );
  });
  return { container, onGenerate };
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
});

describe('InterviewerFirstQuestionComposer', () => {
  it('uses a centered editorial card matching the selected concept', () => {
    const { container } = renderComposer();
    const composer = container.querySelector('[data-first-question-composer]');

    expect(composer?.className).toContain('max-w-[680px]');
    expect(composer?.className).toContain('rounded-lg');
    expect(composer?.className).toContain('border-[var(--ui-border)]');
    expect(composer?.className).toContain('bg-[var(--ui-surface-card)]');
    expect(composer?.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(
      container.querySelector('[data-first-question-shortcut]')
    ).toBeNull();
  });

  it('does not submit with command enter', () => {
    const { container, onGenerate } = renderComposer();
    const direction = container.querySelector<HTMLTextAreaElement>(
      '[data-first-question-direction]'
    );
    expect(direction).not.toBeNull();

    fireEvent.change(direction as HTMLTextAreaElement, {
      target: { value: '  C++ 并发  ' },
    });
    fireEvent.keyDown(direction as HTMLTextAreaElement, {
      key: 'Enter',
      metaKey: true,
    });

    expect(onGenerate).not.toHaveBeenCalled();
  });
});
