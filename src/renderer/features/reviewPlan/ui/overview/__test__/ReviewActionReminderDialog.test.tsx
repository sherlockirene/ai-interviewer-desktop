// @vitest-environment jsdom
// 复习行动提醒只展示当前真正可执行的决策。
import 'renderer/__test__/useChineseTestLanguage';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewActionReminderDialog } from '../ReviewActionReminderDialog';

afterEach(cleanup);

describe('ReviewActionReminderDialog', () => {
  it('只有未完成草稿而没有到期卡片时不提供无效的重新开始入口', () => {
    render(
      <ReviewActionReminderDialog
        estimatedMinutes={0}
        isOpen
        kind="resume"
        onDismiss={vi.fn()}
        onRestart={vi.fn()}
        onResume={vi.fn()}
        onStart={vi.fn()}
        readyCount={0}
      />
    );

    expect(screen.getByText('继续未完成复习')).toBeTruthy();
    expect(screen.queryByText('重新开始今日复习')).toBeNull();
  });

  it('未完成模拟考试只提供继续模拟考试，不提供重考入口', () => {
    render(
      <ReviewActionReminderDialog
        estimatedMinutes={20}
        isOpen
        kind="resume"
        onDismiss={vi.fn()}
        onRestart={vi.fn()}
        onResume={vi.fn()}
        onStart={vi.fn()}
        readyCount={4}
        resumablePracticeMode="exam"
      />
    );

    expect(screen.getByRole('heading', { name: '继续模拟考试' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '继续模拟考试' })
    ).toBeTruthy();
    expect(screen.queryByText('继续上次复习')).toBeNull();
    expect(screen.queryByText('重新开始今日复习')).toBeNull();
  });

  it('已开始后续复习后退出时，全局提醒显示继续后续复习', () => {
    render(
      <ReviewActionReminderDialog
        estimatedMinutes={8}
        isOpen
        kind="resume"
        onDismiss={vi.fn()}
        onRestart={vi.fn()}
        onResume={vi.fn()}
        onStart={vi.fn()}
        readyCount={2}
        resumableSessionSegment="ahead"
      />
    );

    expect(screen.getByRole('heading', { name: '继续后续复习' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '继续后续复习' })
    ).toBeTruthy();
  });

  it('今日建议已完成只剩提前卡时，全局提醒显示提前开始后续复习', () => {
    render(
      <ReviewActionReminderDialog
        estimatedMinutes={8}
        isOpen
        kind="ready"
        onDismiss={vi.fn()}
        onRestart={vi.fn()}
        onResume={vi.fn()}
        onStart={vi.fn()}
        readyCount={2}
        readySegment="ahead"
      />
    );

    expect(
      screen.getByRole('heading', { name: '提前开始后续复习' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '提前开始后续复习' })
    ).toBeTruthy();
  });

  it('模拟考试已解锁时，全局提醒使用模拟考试入口和考试卡数', () => {
    render(
      <ReviewActionReminderDialog
        estimatedMinutes={8}
        isOpen
        kind="ready"
        onDismiss={vi.fn()}
        onRestart={vi.fn()}
        onResume={vi.fn()}
        onStart={vi.fn()}
        readyCount={2}
        trainingAction="exam"
      />
    );

    expect(screen.getByRole('heading', { name: '开始模拟考试' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '开始模拟考试' })
    ).toBeTruthy();
    expect(screen.getByText(/乱序作答 2 张计划卡/)).toBeTruthy();
    expect(screen.queryByText('今日复习已准备好')).toBeNull();
  });
});
