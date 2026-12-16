// @vitest-environment jsdom
// 中文：讲解卡展示每幕解释并提供可用的自动播放控制。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductStageGuideCard } from '../ProductStageGuideCard';

describe('ProductStageGuideCard', () => {
  afterEach(() => cleanup());

  it('shows the current scene explanation, action, and estimated progress', () => {
    render(
      <ProductStageGuideCard
        step="evidence"
        action="回到回答现场，找到值得放大的优势与下一步"
        durationMs={7200}
        timingKey={3}
        cueReady
        paused={false}
        onTogglePause={vi.fn()}
        onTakeover={vi.fn()}
      />
    );

    expect(screen.getByText('02 / 03 · 单题诊断')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '单题诊断：改进具体回答' })).toBeTruthy();
    expect(screen.getByText('逐题查看回答评分和改进建议，了解哪里答得好、遗漏了什么，以及下次怎么答。')).toBeTruthy();
    expect(screen.getByText('自动讲解 · 约 8 秒')).toBeTruthy();
    expect(screen.queryByText('镜头提示')).toBeNull();
    expect(screen.getByText('回到回答现场，找到值得放大的优势与下一步')).toBeTruthy();
    expect(screen.getByTestId('guide-reading-progress').getAttribute('data-active')).toBe('true');
    expect(screen.getByTestId('guide-reading-progress').getAttribute('data-duration-ms')).toBe('7200');
  });

  it('toggles pause and offers direct operation', () => {
    const onTogglePause = vi.fn();
    const onTakeover = vi.fn();
    render(
      <ProductStageGuideCard
        step="overview"
        action="展开完整报告，从整体表现找到突破口"
        durationMs={6400}
        timingKey={1}
        cueReady
        paused
        onTogglePause={onTogglePause}
        onTakeover={onTakeover}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '继续自动导览' }));
    fireEvent.click(screen.getByRole('button', { name: '开始自由探索' }));

    expect(onTogglePause).toHaveBeenCalledOnce();
    expect(onTakeover).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: '继续自动导览' }).textContent).toContain(
      '继续讲解'
    );
    expect(screen.getByTestId('guide-reading-progress').getAttribute('data-active')).toBe('true');
  });

  it('keeps pause disabled while the guided cursor is still moving', () => {
    render(
      <ProductStageGuideCard
        step="overview"
        action="正在打开整轮复盘"
        durationMs={6400}
        timingKey={1}
        cueReady={false}
        paused={false}
        onTogglePause={vi.fn()}
        onTakeover={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: '暂停自动导览' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: '暂停自动导览' }).getAttribute('title')).toBe(
      '操作完成后即可暂停'
    );
  });
});
