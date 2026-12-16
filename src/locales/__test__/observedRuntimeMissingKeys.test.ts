import { describe, expect, it } from 'vitest';
import enInterview from '../en/interview.json';
import enSettings from '../en/settings.json';
import zhCnInterview from '../zh-CN/interview.json';
import zhCnSettings from '../zh-CN/settings.json';
import {
  buildByokAddFieldLabelDictionary,
  buildProviderModelErrorMessages,
} from '../../renderer/features/settings/model/settingsProviderUiRegistry';
import { BUILTIN_AI_PROVIDER_IDS } from '../../shared/providers';

type LocaleRecord = Record<string, unknown>;

/** 中文：读取 locale 中由点分隔的嵌套翻译键。 */
const readLocalePath = (source: LocaleRecord, path: string): unknown =>
  path.split('.').reduce<unknown>((current, segment) => {
    if (current && typeof current === 'object' && segment in current) {
      return (current as LocaleRecord)[segment];
    }
    return undefined;
  }, source);

/** 中文：本次运行时实际触发缺失警告的设置页翻译键。 */
const OBSERVED_SETTINGS_KEYS = [
  'page.diagnostics.heading',
  'page.diagnostics.description',
  'page.diagnostics.toggleLabel',
  'page.diagnostics.toggleHelper',
  'page.diagnostics.exportButtonLabel',
  'page.providerSettings.available.authStatusErrorMessages.speech_request_failed',
] as const;

const LOCALES = [
  {
    name: 'en',
    settings: enSettings as LocaleRecord,
    interview: enInterview as LocaleRecord,
  },
  {
    name: 'zh-CN',
    settings: zhCnSettings as LocaleRecord,
    interview: zhCnInterview as LocaleRecord,
  },
] as const;

describe('observed runtime i18n keys', () => {
  it.each(LOCALES)(
    'contains observed settings keys and generated provider labels in $name',
    locale => {
      for (const path of OBSERVED_SETTINGS_KEYS) {
        expect(readLocalePath(locale.settings, path), path).toBeTypeOf('string');
      }

      const providerIds = BUILTIN_AI_PROVIDER_IDS as readonly string[];
      for (const providerId of providerIds) {
        const path = `page.providerSettings.available.providers.${providerId}`;
        expect(readLocalePath(locale.settings, path), path).toBeTypeOf('string');
      }

      for (const fieldToken of Object.keys(buildByokAddFieldLabelDictionary())) {
        const path = `page.providerSettings.available.addByokLabels.${fieldToken}`;
        expect(readLocalePath(locale.settings, path), path).toBeTypeOf('string');
      }

      for (const [providerId, errors] of Object.entries(
        buildProviderModelErrorMessages()
      )) {
        for (const errorCode of Object.keys(errors)) {
          const path = `page.providerSettings.available.providerModelErrorMessages.${providerId}.${errorCode}`;
          expect(readLocalePath(locale.settings, path), path).toBeTypeOf(
            'string'
          );
        }
      }
    }
  );

  it.each(LOCALES)(
    'contains context extraction summary labels in $name',
    locale => {
      for (const entity of ['resume', 'job'] as const) {
        const path = `contextPanel.${entity}.status.summaryLabel`;
        expect(readLocalePath(locale.interview, path), path).toBeTypeOf(
          'string'
        );
      }
    }
  );
});
