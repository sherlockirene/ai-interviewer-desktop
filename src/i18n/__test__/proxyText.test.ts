import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../index';
import { translateI18nText } from '../proxyText';

afterEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

describe('i18n text helpers', () => {
  it('translates interpolation text with the active language', async () => {
    await i18n.changeLanguage('en');

    expect(
      translateI18nText(
        'reviewPlan',
        'ui.queuePanel.currentRound',
        '本轮将复习 {{count}} 张 · 预计 {{minutes}} 分钟',
        { count: 3, minutes: 12 }
      )
    ).toBe('This round: 3 cards · about 12 minutes');
  });
});
