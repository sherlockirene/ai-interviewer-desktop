// @vitest-environment jsdom
// 中文：验证完整页面通知实验的筛选、已读和导出入口。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NotificationExperience } from '../NotificationExperience';

vi.mock('../productStage/ProductStageApplication', () => ({ ProductStageApplication: () => <main data-testid="full-app"><div className="interview-toolbar__actions"><div className="notification-inbox"><button className="notification-inbox-trigger">原通知</button></div></div>完整软件页面</main> }));
afterEach(() => cleanup());

it('在完整应用上显示通知历史，并可以筛选未读和选择导出格式', () => {
  render(<NotificationExperience scene="history" />);
  expect(screen.getByTestId('full-app')).toBeTruthy();
  expect(screen.getByText('模拟面试出题失败')).toBeTruthy();
  expect(screen.getByText('昨天')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /未读/ }));
  expect(screen.queryByText('岗位信息提取完成')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '导出记录' }));
  expect(screen.getByRole('button', { name: /文本/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /JSON/ })).toBeTruthy();
});

it('清空状态提供清晰的空态', () => {
  render(<NotificationExperience scene="empty" />);
  expect(screen.getByTestId('full-app')).toBeTruthy();
  expect(screen.getByText('暂无通知')).toBeTruthy();
});

it('通知入口位于真实工具栏插槽，点击外部和 Esc 均可关闭', () => {
  render(<NotificationExperience scene="history" />);
  const bell = screen.getByRole('button', { name: '打开通知' });
  expect(bell.closest('.notification-inbox')).not.toBeNull();
  fireEvent.pointerDown(screen.getByTestId('full-app'));
  expect(screen.queryByRole('region', { name: '通知中心' })).toBeNull();
  fireEvent.click(bell);
  expect(screen.getByRole('region', { name: '通知中心' })).toBeTruthy();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('region', { name: '通知中心' })).toBeNull();
});
