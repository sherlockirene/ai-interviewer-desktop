import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type AnyRecord = Record<string, unknown>;

const readSettingsLocale = (locale: 'en' | 'zh-CN'): AnyRecord => {
  const filePath = resolve(process.cwd(), `src/locales/${locale}/settings.json`);
  return JSON.parse(readFileSync(filePath, 'utf8')) as AnyRecord;
};

const readByPath = (input: AnyRecord, path: string): unknown => {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as AnyRecord)) {
      return (acc as AnyRecord)[key];
    }
    return undefined;
  }, input);
};

const REQUIRED_KEYS = [
  'page.providerSettings.available.providerModelErrorMessages.openai.provider_not_configured',
  'page.providerSettings.available.providerModelErrorMessages.openai.retryable',
  'page.providerSettings.available.providerModelErrorMessages.openai.fatal',
  'page.providerSettings.available.providerModelErrorMessages.openai.permission_denied',
  'page.providerSettings.available.providerModelErrorMessages.ollama.provider_not_configured',
  'page.providerSettings.available.providerModelErrorMessages.ollama.retryable',
  'page.providerSettings.available.providerModelErrorMessages.ollama.fatal',
  'page.providerSettings.available.providerModelErrorMessages.ollama.permission_denied',
] as const;

describe('settings locale provider model error keys', () => {
  for (const locale of ['en', 'zh-CN'] as const) {
    it(`contains provider model error keys in ${locale}`, () => {
      const settings = readSettingsLocale(locale);
      for (const key of REQUIRED_KEYS) {
        expect(readByPath(settings, key)).toBeTypeOf('string');
      }
    });
  }
});
