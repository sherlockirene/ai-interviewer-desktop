import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type AnyRecord = Record<string, unknown>;

const readInterviewLocale = (locale: 'en' | 'zh-CN'): AnyRecord => {
  const filePath = resolve(process.cwd(), `src/locales/${locale}/interview.json`);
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

const UPDATE_REQUIRED_KEYS = [
  'main.replayControls.updateAvailable',
  'main.replayControls.updateVersion',
  'main.replayControls.updateError',
  'main.replayControls.updateRetry',
  'main.replayControls.updateChecking',
  'main.replayControls.updateDownload',
  'main.replayControls.updateInstallHint',
] as const;

describe('interview locale update keys', () => {
  for (const locale of ['en', 'zh-CN'] as const) {
    it(`contains all update-related keys in ${locale}`, () => {
      const interview = readInterviewLocale(locale);
      for (const key of UPDATE_REQUIRED_KEYS) {
        expect(
          readByPath(interview, key),
          `key "${key}" missing in ${locale}/interview.json`
        ).toBeTypeOf('string');
      }
    });
  }
});
