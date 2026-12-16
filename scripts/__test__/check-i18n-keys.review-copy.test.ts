import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  collectFiles,
  extractKeys,
  keyExists,
  loadLocales,
} from '../check-i18n-keys';

describe('review copy i18n key scanner', () => {
  it('extracts proxy, helper, and model display keys', () => {
    const keys = extractKeys(`
      const text = createI18nTextProxy('reviewPlan', 'ui.queuePanel', {
        title: '标题',
        actions: {
          retry: '重试',
          states: {
            loading: '加载中',
          },
        },
      });
      translateI18nText('interview', 'reviewInsights.sessionReport.question.questionHeader', '题目');
      reviewPlanModelText('queue.currentRound', '本轮');
      text.title;
    `);

    expect(keys.get('reviewPlan')).toEqual(
      new Set([
        'ui.queuePanel',
        'ui.queuePanel.title',
        'ui.queuePanel.actions.retry',
        'ui.queuePanel.actions.states.loading',
        'model.queue.currentRound',
      ])
    );
    expect(keys.get('interview')).toEqual(
      new Set(['reviewInsights.sessionReport.question.questionHeader'])
    );
  });

  it('keeps every renderer translation key present in both supported locales', () => {
    const locales = loadLocales();
    const sourceFiles = collectFiles(path.join(process.cwd(), 'src/renderer'));
    const missing: string[] = [];

    for (const file of sourceFiles) {
      const source = readFileSync(file, 'utf8');
      for (const [namespace, keys] of extractKeys(source)) {
        for (const key of keys) {
          for (const locale of ['en', 'zh-CN']) {
            const resources = locales[locale]?.[namespace];
            if (!resources || !keyExists(resources, key)) {
              missing.push(`${locale}:${namespace}.${key}`);
            }
          }
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
