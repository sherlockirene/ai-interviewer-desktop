import { afterEach, describe, expect, it } from 'vitest';
import i18n from 'i18n/index';
import {
  formatReviewPlanDate,
  reviewPlanModelText,
} from '../reviewPlanModelText';

afterEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

describe('review plan model text', () => {
  it('translates model copy with the active language', async () => {
    await i18n.changeLanguage('en');

    expect(
      reviewPlanModelText(
        'queue.currentRound',
        '本轮将复习 {{count}} 张 · 预计 {{minutes}} 分钟',
        { count: 3, minutes: 12 }
      )
    ).toBe('This round: 3 cards · about 12 minutes');
  });

  it('formats dates using the active locale', async () => {
    await i18n.changeLanguage('en');

    expect(formatReviewPlanDate(new Date(2026, 7, 20))).toBe('Aug 20');
  });
});
