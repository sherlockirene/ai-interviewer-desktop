// Unit tests for embedding app-update.yml into packaged app resources.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { embedAppUpdateBundleConfig } from '../appUpdateBundleConfig';

const writeFileMock = vi.fn();
const mkdirMock = vi.fn();

vi.mock('node:fs/promises', () => ({
  mkdir: (...args: unknown[]) => mkdirMock(...args),
  writeFile: (...args: unknown[]) => writeFileMock(...args),
}));

describe('embedAppUpdateBundleConfig', () => {
  beforeEach(() => {
    mkdirMock.mockReset();
    writeFileMock.mockReset();
  });

  it('writes app-update.yml when update url is provided', async () => {
    await embedAppUpdateBundleConfig({
      appOutDir: '/tmp/mac-arm64',
      productFilename: '面试舱',
      packageName: 'ai-interviewer',
      provider: 'generic',
      updateBaseUrl: 'http://127.0.0.1:5500',
      arch: 'arm64',
    });

    expect(mkdirMock).toHaveBeenCalledWith(
      '/tmp/mac-arm64/面试舱.app/Contents/Resources',
      { recursive: true }
    );
    expect(writeFileMock).toHaveBeenCalledWith(
      '/tmp/mac-arm64/面试舱.app/Contents/Resources/app-update.yml',
      [
        'provider: generic',
        'url: http://127.0.0.1:5500',
        'updaterCacheDirName: ai-interviewer-arm64-updater',
        '',
      ].join('\n'),
      'utf8'
    );
  });

  it('writes an isolated Intel feed and updater cache', async () => {
    await embedAppUpdateBundleConfig({
      appOutDir: '/tmp/mac',
      productFilename: '面试舱',
      packageName: 'ai-interviewer',
      provider: 'generic',
      updateBaseUrl: 'https://example.com/releases/latest',
      arch: 'x64',
    });

    expect(writeFileMock).toHaveBeenCalledWith(
      '/tmp/mac/面试舱.app/Contents/Resources/app-update.yml',
      [
        'provider: generic',
        'url: https://example.com/releases/latest/x64',
        'updaterCacheDirName: ai-interviewer-x64-updater',
        '',
      ].join('\n'),
      'utf8'
    );
  });

  it('does nothing when update url is blank', async () => {
    await embedAppUpdateBundleConfig({
      appOutDir: '/tmp/mac-arm64',
      productFilename: '面试舱',
      packageName: 'ai-interviewer',
      provider: 'generic',
      updateBaseUrl: '   ',
      arch: 'arm64',
    });

    expect(mkdirMock).not.toHaveBeenCalled();
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it('embeds the official GitHub Release provider without credentials', async () => {
    await embedAppUpdateBundleConfig({
      appOutDir: '/tmp/mac-arm64',
      productFilename: '面试舱',
      packageName: 'ai-interviewer',
      provider: 'github',
      arch: 'arm64',
    });

    expect(writeFileMock).toHaveBeenCalledWith(
      '/tmp/mac-arm64/面试舱.app/Contents/Resources/app-update.yml',
      [
        'provider: github',
        'owner: sherlockirene',
        'repo: ai-interviewer-desktop',
        'releaseType: release',
        'updaterCacheDirName: ai-interviewer-arm64-updater',
        '',
      ].join('\n'),
      'utf8'
    );
  });
});
