// Tests verifying notification i18n namespace completeness.
import { describe, expect, it } from 'vitest';
import zhCn from '../../locales/zh-CN/notification.json';
import en from '../../locales/en/notification.json';

describe('notification i18n namespace', () => {
  it('长期记忆提示描述请求检索失败，不预设回答已经生成', () => {
    expect(zhCn.aiNotifications.memorySearchDegraded).toContain('本次请求');
    expect(zhCn.aiNotifications.memorySearchDegraded).not.toContain('本次回答');
    expect(en.aiNotifications.memorySearchDegraded).toContain('request');
  });
  it('zh-CN and en have identical key structure', () => {
    const getKeys = (obj: unknown, prefix = ''): string[] => {
      const keys: string[] = [];
      if (typeof obj === 'object' && obj !== null) {
        for (const [key, value] of Object.entries(obj)) {
          const fullKey = prefix ? `${prefix}.${key}` : key;
          if (typeof value === 'object' && value !== null) {
            keys.push(...getKeys(value, fullKey));
          } else {
            keys.push(fullKey);
          }
        }
      }
      return keys.sort();
    };

    const zhKeys = getKeys(zhCn);
    const enKeys = getKeys(en);
    expect(zhKeys).toEqual(enKeys);
  });

  it('contains product state messages', () => {
    expect(zhCn).toHaveProperty('productStates.anonymous_required');
    expect(zhCn).toHaveProperty('productStates.reauth_required');
    expect(zhCn).toHaveProperty('productStates.fatal_unknown');
  });

  it('contains STT notification messages', () => {
    expect(zhCn).toHaveProperty('stt.micPermissionDenied');
    expect(zhCn).toHaveProperty('stt.speechPermissionDenied');
    expect(zhCn).toHaveProperty('stt.captureNoSource');
    expect(zhCn).toHaveProperty('stt.commitWindowFailed');
  });

  it('contains AI notification messages', () => {
    expect(zhCn).toHaveProperty('ai.invalidResult');
    expect(zhCn).toHaveProperty('ai.ollamaConnectionRefused');
    expect(zhCn).toHaveProperty('ai.providerNotConfigured');
  });

  it('contains action labels', () => {
    expect(zhCn).toHaveProperty('actions.goLogin');
    expect(zhCn).toHaveProperty('actions.openSettings');
    expect(zhCn).toHaveProperty('actions.retry');
    expect(zhCn).toHaveProperty('actions.contactSupport');
  });

  it('contains rate-limit templates', () => {
    expect(zhCn).toHaveProperty('rateLimit.exactTemplate');
    expect(zhCn).toHaveProperty('rateLimit.upperBoundTemplate');
    expect(zhCn).toHaveProperty('rateLimit.dailyQuotaTemplate');
  });

  it('contains rate-limit type labels', () => {
    expect(zhCn).toHaveProperty('rateLimit.types.userConcurrency');
    expect(zhCn).toHaveProperty('rateLimit.types.providerConcurrency');
    expect(zhCn).toHaveProperty('rateLimit.types.perMinuteRate');
  });
});
