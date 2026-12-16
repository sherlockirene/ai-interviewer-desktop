// @vitest-environment jsdom
// 中文：真实卡片点击到正式处理器、Store 与消息中心的交互闭环。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it } from 'vitest';
import i18n from 'i18n';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { CapabilitySelectionFeedback } from '../__storybooks__/CapabilitySelectionFeedback';

beforeAll(async () => { await i18n.changeLanguage('zh-CN'); });
afterEach(cleanup);

it('失效立即提醒；关闭后点击选中卡片仍反馈，路由和模型始终保留', () => {
  render(<CapabilitySelectionFeedback />);
  const before = useSettingsStore.getState().capabilitySelectionByDomain.embedding;
  fireEvent.click(screen.getByRole('button', { name: '模拟模型失效' }));
  expect(screen.getByTestId('notification-banner')).toBeTruthy();
  const center = getNotificationRuntime().center;
  expect(center.getState().history[0]?.occurrences).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: '重复刷新失效状态' }));
  expect(center.getState().history[0]?.occurrences).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: /关闭通知|Close notification/ }));
  fireEvent.click(document.querySelector('article.capability-card')!);
  expect(screen.getByTestId('notification-banner')).toBeTruthy();
  expect(useSettingsStore.getState().capabilitySelectionByDomain.embedding).toEqual(before);
  expect(center.getState().messages[0]?.reason).toBe('catalog_empty');
  expect(document.querySelectorAll('[data-capability-status]')).toHaveLength(1);
  expect(useSettingsStore.getState().selectedModelByDomain.embedding.ollama).toBe('embeddinggemma:latest');
});
