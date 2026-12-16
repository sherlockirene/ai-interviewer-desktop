// 中文：导出的历史不包含活动请求或重试上下文。
import { expect, it } from 'vitest';
import { NotificationCenter } from '../core/NotificationCenter';
import * as exporter from '../core/notificationHistoryExport';

it('导出安全历史为可读文本和 JSON', () => {
  expect(typeof exporter.serializeNotificationHistory).toBe('function');
  const center = new NotificationCenter();
  center.notify({ level: 'error', code: 'failed', message: '请求失败', retryContext: { kind: 'ai_request', question: '敏感请求正文' } });
  const history = center.getState().history;
  const json = exporter.serializeNotificationHistory(history, 'json');
  expect(JSON.parse(json)[0]).toMatchObject({ code: 'failed', message: '请求失败' });
  expect(json).not.toContain('敏感请求正文');
  expect(exporter.serializeNotificationHistory(history, 'text')).toContain('请求失败');
});
