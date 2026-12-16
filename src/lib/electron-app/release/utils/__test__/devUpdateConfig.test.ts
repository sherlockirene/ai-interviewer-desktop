import { describe, expect, it } from 'vitest';

import {
  buildDevAppUpdateConfig,
  resolveDevUpdateAppVersion,
} from '../devUpdateConfig';

describe('devUpdateConfig', () => {
  it('builds generic dev-app-update.yml content', () => {
    expect(
      buildDevAppUpdateConfig('http://127.0.0.1:5500', 'ai-interviewer')
    ).toBe(
      [
        'provider: generic',
        'url: http://127.0.0.1:5500',
        'updaterCacheDirName: ai-interviewer-updater',
        '',
      ].join('\n')
    );
  });

  it('derives previous patch version for dev updater', () => {
    expect(resolveDevUpdateAppVersion('0.0.2')).toBe('0.0.1');
  });

  it('keeps package version when feed version is already newer', () => {
    expect(resolveDevUpdateAppVersion('0.0.1', '0.0.2')).toBe('0.0.1');
  });

  it('rejects patch-zero versions for dev updater override', () => {
    expect(() => resolveDevUpdateAppVersion('0.1.0')).toThrowError(
      /patch version/i
    );
  });
});
