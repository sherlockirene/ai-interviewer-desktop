// 总览的加载、错误和空计划状态应由独立展示分支统一呈现。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ReviewPlanOverviewWorkspaceStateBranch } from '../ReviewPlanOverviewWorkspaceStateBranch';

vi.mock('react-router-dom', () => ({
  Link: ({
    children,
    to,
  }: {
    children: ReactNode;
    to: string;
  }) => <a href={to}>{children}</a>,
}));

describe('ReviewPlanOverviewWorkspaceStateBranch', () => {
  it('加载中只展示稳定加载提示', () => {
    render(<ReviewPlanOverviewWorkspaceStateBranch state="loading" />);

    expect(screen.getByText('正在恢复复习计划…')).toBeTruthy();
  });

  it('错误态提供重新加载动作', () => {
    const onReload = vi.fn();
    render(
      <ReviewPlanOverviewWorkspaceStateBranch
        onReload={onReload}
        state="error"
        error="load_failed"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '重新加载' }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('空计划态提供返回面试入口', () => {
    render(<ReviewPlanOverviewWorkspaceStateBranch state="empty" />);

    expect(
      screen.getByRole('link', { name: '返回面试并选择方向' }).getAttribute('href')
    ).toBe('/');
  });
});
