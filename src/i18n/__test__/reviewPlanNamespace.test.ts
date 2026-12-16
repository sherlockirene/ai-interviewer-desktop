import { describe, expect, it } from 'vitest';
import { I18N_NAMESPACES, i18nResources } from '../resources';

const getValue = (
  source: Record<string, unknown>,
  path: string
): unknown =>
  path.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in current) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, source);

const getLeafPaths = (
  value: unknown,
  prefix = ''
): string[] => {
  if (typeof value === 'string') return [prefix];
  if (!value || typeof value !== 'object') return [];

  return Object.entries(value).flatMap(([key, child]) =>
    getLeafPaths(child, prefix ? `${prefix}.${key}` : key)
  );
};

describe('reviewPlan i18n namespace', () => {
  it('registers reviewPlan for both supported languages', () => {
    expect(I18N_NAMESPACES).toContain('reviewPlan');
    expect(getValue(i18nResources.en, 'reviewPlan')).toBeDefined();
    expect(getValue(i18nResources['zh-CN'], 'reviewPlan')).toBeDefined();
  });

  it('keeps the reviewPlan leaf key set identical across languages', () => {
    const enKeys = getLeafPaths(
      getValue(i18nResources.en, 'reviewPlan')
    ).sort();
    const zhCnKeys = getLeafPaths(
      getValue(i18nResources['zh-CN'], 'reviewPlan')
    ).sort();

    expect(enKeys).toEqual(zhCnKeys);
    expect(enKeys).toEqual(
      expect.arrayContaining([
        'page.loading',
        'page.empty',
        'page.emptyDescription',
        'page.emptyAction',
        'pageShell.title',
        'pageShell.description',
        'pageShell.back',
        'sidebar.title',
        'sidebar.searchPlaceholder',
        'deleteDialog.confirm',
        'fsrsHybridSchedule.sectionTitle',
        'fsrsStageLifecycle.sectionTitle',
      ])
    );
  });
});
