import { describe, expect, it } from 'vitest';
import * as path from 'node:path';
import { resolveScreenshotAppUrlToPath } from '../screenshotUrlResolver';

describe('resolveScreenshotAppUrlToPath', () => {
  const userDataPath = '/tmp/app-user-data';

  it('resolves valid screenshot app url to local path', () => {
    const result = resolveScreenshotAppUrlToPath(
      'app://screenshots/session-1/shot-1.png',
      userDataPath
    );

    expect(result).toBe(
      path.join(
        userDataPath,
        'sessions',
        'session-1',
        'screenshots',
        'shot-1.png'
      )
    );
  });

  it('returns null for non-screenshot host', () => {
    const result = resolveScreenshotAppUrlToPath(
      'app://other/session-1/shot-1.png',
      userDataPath
    );

    expect(result).toBeNull();
  });

  it('returns null for invalid url', () => {
    const result = resolveScreenshotAppUrlToPath(
      'not-a-valid-url',
      userDataPath
    );

    expect(result).toBeNull();
  });

  it('returns null for incomplete screenshot path', () => {
    const result = resolveScreenshotAppUrlToPath(
      'app://screenshots/session-1',
      userDataPath
    );

    expect(result).toBeNull();
  });

  it('returns null for traversal path', () => {
    const result = resolveScreenshotAppUrlToPath(
      'app://screenshots/session-1/../secret.png',
      userDataPath
    );

    expect(result).toBeNull();
  });
});
