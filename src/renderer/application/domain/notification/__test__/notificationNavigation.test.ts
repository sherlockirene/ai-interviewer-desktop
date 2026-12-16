// 中文：通知导航不执行 AI 或 STT，主页面与设置页复用相同语义。
import { expect, it, vi } from 'vitest';
import { runNotificationNavigation } from '../core/notificationNavigation';
import { OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION } from '../mappings/shared/ocrNotifications';

it('OCR 未配置通知导航保留不含服务商的 OCR 页面目标', () => {
  const ports = { openSettings: vi.fn(), openExternal: vi.fn(), contactSupport: vi.fn(), purchaseUrl: null };
  const action = OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION.action;
  expect(action).toBeDefined();
  if (action) runNotificationNavigation(action, ports);
  expect(ports.openSettings).toHaveBeenCalledWith({ section: 'provider', domain: 'ocr' });
});

it('安全打开关联会话，缺少标识时不导航', () => {
  const openSession = vi.fn();
  const ports = { openSettings: vi.fn(), openExternal: vi.fn(), contactSupport: vi.fn(), purchaseUrl: null, openSession };
  expect(runNotificationNavigation({ id: 'open_session', label: '', sessionId: 'session-1' }, ports)).toBe(true);
  expect(openSession).toHaveBeenCalledWith('session-1');
  expect(runNotificationNavigation({ id: 'open_session', label: '' }, ports)).toBe(false);
});

it('normalizes settings targets, falls back for purchase, and rejects retry', () => {
  const ports = { openSettings: vi.fn(), openExternal: vi.fn(), contactSupport: vi.fn(), onPurchaseUnavailable: vi.fn(), purchaseUrl: null };
  expect(runNotificationNavigation({ id: 'open_settings', label: '', settingsTarget: { section: 'provider', domain: 'embedding', providerId: 'ollama' } }, ports)).toBe(true);
  expect(ports.openSettings).toHaveBeenLastCalledWith({ section: 'provider', domain: 'embedding', providerId: 'ollama' });
  runNotificationNavigation({ id: 'open_web_purchase', label: '' }, ports);
  expect(ports.openSettings).toHaveBeenLastCalledWith({ section: 'account' });
  expect(runNotificationNavigation({ id: 'retry', label: '' }, ports)).toBe(false);
  expect(ports.openExternal).not.toHaveBeenCalled();
});
