// GitHub is the primary feed; OSS is used only after a GitHub request fails.
import { describe, expect, it, vi } from 'vitest';
import {
  GITHUB_UPDATE_FEED,
  createUpdateSourceFailover,
  resolveMacFallbackArtifactUrl,
} from '../updateSourceFailover';

const createUpdater = () => ({
  setFeedURL: vi.fn(),
  checkForUpdates: vi.fn(),
  downloadUpdate: vi.fn(),
});

describe('update source failover', () => {
  it('uses GitHub first and leaves OSS untouched when GitHub succeeds', async () => {
    const updater = createUpdater();
    updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: false });
    const sources = createUpdateSourceFailover({
      updater,
      fallbackFeedUrl: 'https://oss.example.com/releases/latest',
    });

    await sources.checkForUpdates();

    expect(updater.setFeedURL).toHaveBeenCalledExactlyOnceWith(
      GITHUB_UPDATE_FEED
    );
    expect(updater.checkForUpdates).toHaveBeenCalledOnce();
    expect(sources.activeSource).toBe('github');
  });

  it('starts from the user-selected OSS source', async () => {
    const updater = createUpdater();
    updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true });
    const sources = createUpdateSourceFailover({
      updater,
      fallbackFeedUrl: 'https://oss.example.com/releases/latest',
    });

    await sources.checkForUpdates('oss');

    expect(updater.setFeedURL).toHaveBeenCalledExactlyOnceWith({
      provider: 'generic',
      url: 'https://oss.example.com/releases/latest',
    });
    expect(sources.activeSource).toBe('oss');
  });

  it('retries the update check from OSS after GitHub fails', async () => {
    const updater = createUpdater();
    updater.checkForUpdates
      .mockRejectedValueOnce(new Error('github unavailable'))
      .mockResolvedValueOnce({ isUpdateAvailable: true });
    const sources = createUpdateSourceFailover({
      updater,
      fallbackFeedUrl: 'https://oss.example.com/releases/latest',
    });

    const result = await sources.checkForUpdates();

    expect(result).toEqual({ isUpdateAvailable: true });
    expect(updater.setFeedURL).toHaveBeenNthCalledWith(1, GITHUB_UPDATE_FEED);
    expect(updater.setFeedURL).toHaveBeenNthCalledWith(2, {
      provider: 'generic',
      url: 'https://oss.example.com/releases/latest',
    });
    expect(sources.activeSource).toBe('oss');
  });

  it('rechecks OSS and retries a failed GitHub download', async () => {
    const updater = createUpdater();
    updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true });
    updater.downloadUpdate
      .mockRejectedValueOnce(new Error('github download failed'))
      .mockResolvedValueOnce(['downloaded.zip']);
    const sources = createUpdateSourceFailover({
      updater,
      fallbackFeedUrl: 'https://oss.example.com/releases/latest',
    });

    await sources.checkForUpdates();
    await expect(sources.downloadUpdate()).resolves.toEqual(['downloaded.zip']);

    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2);
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(2);
    expect(sources.activeSource).toBe('oss');
  });

  it('does not download an older OSS package when that feed has no update', async () => {
    const updater = createUpdater();
    updater.checkForUpdates
      .mockResolvedValueOnce({ isUpdateAvailable: true })
      .mockResolvedValueOnce({ isUpdateAvailable: false });
    updater.downloadUpdate.mockRejectedValueOnce(
      new Error('github download failed')
    );
    const sources = createUpdateSourceFailover({
      updater,
      fallbackFeedUrl: 'https://oss.example.com/releases/latest',
    });

    await sources.checkForUpdates();
    await expect(sources.downloadUpdate()).rejects.toThrow(
      'github download failed'
    );

    expect(updater.downloadUpdate).toHaveBeenCalledOnce();
    expect(sources.activeSource).toBe('oss');
  });

  it('resolves architecture-specific Mac fallback DMGs', () => {
    expect(
      resolveMacFallbackArtifactUrl(
        'https://oss.example.com/releases/latest',
        '0.2.9',
        'arm64'
      )
    ).toBe(
      'https://oss.example.com/releases/v0.2.9/ai-interviewer-v0.2.9-mac-arm64.dmg'
    );
    expect(
      resolveMacFallbackArtifactUrl(
        'https://oss.example.com/releases/latest/x64',
        '0.2.9',
        'x64'
      )
    ).toBe(
      'https://oss.example.com/releases/v0.2.9/ai-interviewer-v0.2.9-mac-x64.dmg'
    );
  });
});
