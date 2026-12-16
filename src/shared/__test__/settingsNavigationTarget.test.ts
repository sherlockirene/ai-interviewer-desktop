// 中文：账户入口与能力错误定位只携带白名单导航字段。
import { describe, expect, it } from 'vitest';
import { normalizeSettingsNavigationTarget } from '../settingsNavigationTarget';

describe('settings navigation target', () => {
  it.each(['ai', 'embedding', 'stt', 'ocr', 'tts'] as const)('保留没有服务商的 %s 能力页定位', domain => {
    expect(normalizeSettingsNavigationTarget({ section: 'provider', domain })).toEqual({ section: 'provider', domain });
  });
  it('supports account recovery without retaining provider or arbitrary state', () => {
    expect(
      normalizeSettingsNavigationTarget({
        section: 'account',
        providerId: 'ignored',
        unexpected: 'ignored',
      })
    ).toEqual({ section: 'account' });
  });
  it('keeps invalid routes confined to provider overview', () => {
    expect(normalizeSettingsNavigationTarget({ section: 'unknown' })).toEqual({
      section: 'provider',
    });
  });
});
