// @vitest-environment jsdom
// 中文：确认预览控件只驱动隔离宿主内的正式通知中心。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NotificationPopupFullApp } from '../NotificationPopupFullApp';

const mocks = vi.hoisted(() => ({ notify: vi.fn(), dismiss: vi.fn(), close: vi.fn() }));
vi.mock('../productStage/ProductStageApplication', () => ({ ProductStageApplication: () => <main data-testid="full-app">完整应用<article data-testid="notification-banner-item"><button className="notification-close" onClick={mocks.close}>关闭示例</button></article></main> }));
vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({ getNotificationRuntime: () => ({ center: { notify: mocks.notify, dismiss: mocks.dismiss } }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('在完整应用上提供可重复触发和清除通知的预览控件', () => {
  mocks.notify.mockReturnValue({ id: 'preview-1' });
  render(<NotificationPopupFullApp />);
  expect(screen.getByTestId('full-app')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '显示错误' }));
  expect(mocks.notify).toHaveBeenCalledWith(expect.objectContaining({ level: 'error', ttlMs: null }));
  fireEvent.click(screen.getByRole('button', { name: '清除预览通知' }));
  expect(mocks.dismiss).toHaveBeenCalledWith('preview-1');
});

it('预览关闭动效通过正式弹窗自身的关闭按钮触发', () => {
  render(<NotificationPopupFullApp />);
  fireEvent.click(screen.getByRole('button', { name: '播放关闭动效' }));
  expect(mocks.close).toHaveBeenCalledTimes(1);
});

it('自动演示提供开始和停止入口，并通过通知中心产生示例', () => {
  mocks.notify.mockReturnValue({ id: 'auto-example' });
  render(<NotificationPopupFullApp />);
  fireEvent.click(screen.getByRole('button', { name: '自动演示' }));
  expect(mocks.notify).toHaveBeenCalled();
  expect(screen.getByRole('button', { name: '停止演示' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '停止演示' }));
  expect(screen.getByRole('button', { name: '自动演示' })).toBeTruthy();
});
