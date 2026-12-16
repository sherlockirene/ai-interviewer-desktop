// Unit tests for syncing macOS update artifacts to a local generic feed.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { syncLocalUpdateFeed } from '../localUpdateFeedSync';

const mkdirMock = vi.fn();
const copyFileMock = vi.fn();
const readdirMock = vi.fn();

vi.mock('node:fs/promises', () => ({
  mkdir: (...args: unknown[]) => mkdirMock(...args),
  copyFile: (...args: unknown[]) => copyFileMock(...args),
  readdir: (...args: unknown[]) => readdirMock(...args),
}));

describe('syncLocalUpdateFeed', () => {
  beforeEach(() => {
    mkdirMock.mockReset();
    copyFileMock.mockReset();
    readdirMock.mockReset();
  });

  it('copies latest-mac.yml, zip and blockmap into feed dir', async () => {
    readdirMock.mockResolvedValue([
      'latest-mac.yml',
      'ai-interviewer-v0.0.2-mac.zip',
      'ai-interviewer-v0.0.2-mac.zip.blockmap',
      'ai-interviewer-v0.0.2-mac.dmg',
    ]);

    await syncLocalUpdateFeed({
      distVersionDir: '/tmp/dist/v0.0.2',
      feedDir: '/tmp/feed',
    });

    expect(mkdirMock).toHaveBeenCalledWith('/tmp/feed', { recursive: true });
    expect(copyFileMock).toHaveBeenCalledTimes(3);
    expect(copyFileMock).toHaveBeenCalledWith(
      '/tmp/dist/v0.0.2/latest-mac.yml',
      '/tmp/feed/latest-mac.yml'
    );
    expect(copyFileMock).toHaveBeenCalledWith(
      '/tmp/dist/v0.0.2/ai-interviewer-v0.0.2-mac.zip',
      '/tmp/feed/ai-interviewer-v0.0.2-mac.zip'
    );
    expect(copyFileMock).toHaveBeenCalledWith(
      '/tmp/dist/v0.0.2/ai-interviewer-v0.0.2-mac.zip.blockmap',
      '/tmp/feed/ai-interviewer-v0.0.2-mac.zip.blockmap'
    );
  });

  it('throws when latest-mac.yml is missing', async () => {
    readdirMock.mockResolvedValue(['ai-interviewer-v0.0.2-mac.zip']);

    await expect(
      syncLocalUpdateFeed({
        distVersionDir: '/tmp/dist/v0.0.2',
        feedDir: '/tmp/feed',
      })
    ).rejects.toThrow('latest-mac.yml');
  });
});
