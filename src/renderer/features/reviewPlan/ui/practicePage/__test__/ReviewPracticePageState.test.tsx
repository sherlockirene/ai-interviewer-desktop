// 独立专注复习页原位恢复与错误状态测试。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewPracticePageState } from '../ReviewPracticePageState';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

const renderState = (
  /** 当前状态参数。 */ props: React.ComponentProps<
    typeof ReviewPracticePageState
  >
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(<ReviewPracticePageState {...props} />));
  return container;
};

describe('ReviewPracticePageState', () => {
  it('页面级阻塞状态按内容收敛为居中的阅读宽度，不保留大面积空壳', () => {
    const panel = renderState({
      actionLabel: '返回复习总览',
      description: '当前会话缺少可验证的计划版本或稳定队列，不能安全继续。',
      onAction: vi.fn(),
      status: 'session_unrecoverable',
      title: '无法恢复本次专注复习',
    }).querySelector('[data-review-practice-state]');

    expect(panel?.className).not.toContain('min-h-[28rem]');
    expect(panel?.className).toContain('max-w-3xl');
  });

  it('恢复中和保存中展示进行状态且不提供重复动作', () => {
    const restoring = renderState({
      status: 'restoring',
      title: '正在恢复上次复习',
      description: '正在读取稳定队列、当前卡片和未提交草稿。',
    });
    expect(restoring.textContent).toContain('正在恢复上次复习');
    expect(restoring.querySelector('button')).toBeNull();
    expect(restoring.querySelector('[data-practice-state-spinner]')).toBeTruthy();

    const saving = renderState({
      status: 'saving',
      title: '正在保存本次草稿',
      description: '正在停止语音捕获并保存文字与音频。',
      variant: 'banner',
    });
    expect(saving.querySelector('[data-practice-state-spinner]')).toBeTruthy();
    expect(
      saving.querySelector('[data-review-practice-state]')?.className
    ).not.toContain('min-h-[28rem]');
  });

  it('保存或停止失败时保留证据并提供单一重试动作', () => {
    const onAction = vi.fn();
    const container = renderState({
      actionLabel: '重试停止并保存',
      description: '仍停留在当前卡片，已有回答和音频不会丢失。',
      detail: '成功前不会返回总览。',
      onAction,
      status: 'stt_stop_failed',
      title: '语音捕获尚未安全停止',
      variant: 'banner',
    });

    expect(container.textContent).toContain('已有回答和音频不会丢失');
    expect(container.textContent).toContain('成功前不会返回总览');
    act(() => container.querySelector<HTMLButtonElement>('button')?.click());
    expect(onAction).toHaveBeenCalledOnce();
  });
});
