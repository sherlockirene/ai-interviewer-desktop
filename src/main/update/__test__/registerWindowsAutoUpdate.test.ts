// Windows 使用 NSIS 更新，覆盖 IPC、下载、退出前回收以及失败重试。
import { describe, expect, it, vi } from 'vitest';
import { UPDATE_IPC_CHANNELS } from 'shared/update/ipc';

vi.mock('electron', () => ({
  app: { isPackaged: true, getVersion: () => '0.2.8-rc.1' },
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { handle: vi.fn() },
}));
vi.mock('electron-updater', () => ({ autoUpdater: {} }));

const createHarness = async (enabled = true, fallbackFeedUrl?: string) => {
  const module = await import('../registerWindowsAutoUpdate').catch(() => null);
  expect(module?.registerWindowsAutoUpdate).toBeTypeOf('function');
  if (!module) throw new Error('windows_updater_missing');
  const events = new Map<string, (...args: unknown[]) => void>();
  const ipc = new Map<string, (...args: unknown[]) => unknown>();
  const updater = {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    setFeedURL: vi.fn(),
    checkForUpdates: vi.fn().mockResolvedValue(undefined),
    downloadUpdate: vi.fn().mockResolvedValue(undefined),
    quitAndInstall: vi.fn(),
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => { events.set(event, handler); }),
  };
  const broadcast = vi.fn();
  const schedule = vi.fn();
  const beforeInstall = vi.fn().mockResolvedValue(undefined);
  const result = module.registerWindowsAutoUpdate({
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
    updater,
    isEnabled: enabled,
    getVersion: () => '0.2.8-rc.1',
    broadcast,
    beforeInstall,
    schedule,
    fallbackFeedUrl,
    handle: (channel, callback) => { ipc.set(channel, callback); },
  });
  return { ...result, updater, broadcast, schedule, beforeInstall, ipc, emit: (event: string, value?: unknown) => events.get(event)?.(value) };
};

describe('Windows NSIS update flow', () => {
  it('downloads the EXE with electron-updater and only installs after cleanup', async () => {
    const h = await createHarness();
    expect(h.updater.autoDownload).toBe(false);
    expect(h.updater.autoInstallOnAppQuit).toBe(false);
    expect(h.ipc.size).toBe(5);
    h.emit('update-available', { version: '0.2.8-rc.2', files: [{ url: 'setup.exe' }] });
    expect(await h.installUpdate()).toBe(true);
    expect(h.updater.downloadUpdate).toHaveBeenCalledOnce();
    expect(h.beforeInstall).not.toHaveBeenCalled();
    h.emit('update-downloaded', { version: '0.2.8-rc.2' });
    expect(await h.installUpdate()).toBe(true);
    expect(h.beforeInstall).toHaveBeenCalledOnce();
    expect(h.updater.quitAndInstall).toHaveBeenCalledWith(false, true);
    expect(h.beforeInstall.mock.invocationCallOrder[0]).toBeLessThan(h.updater.quitAndInstall.mock.invocationCallOrder[0]);
  });

  it('preserves the downloaded version and ignores subsequent check/error noise', async () => {
    const h = await createHarness();
    h.emit('update-downloaded', { version: '0.2.8-rc.2' });
    h.emit('checking-for-update');
    h.emit('update-not-available');
    h.emit('error', new Error('late_noise'));
    expect(h.getState()).toEqual({ status: 'downloaded', version: '0.2.8-rc.2', currentVersion: '0.2.8-rc.1' });
  });

  it('does not duplicate downloads on repeated clicks', async () => {
    const h = await createHarness();
    h.emit('update-available', { version: '0.2.8-rc.2' });
    expect(await h.installUpdate()).toBe(true);
    expect(await h.installUpdate()).toBe(false);
    expect(h.updater.downloadUpdate).toHaveBeenCalledOnce();
  });

  it('reports download failure and permits a new check and retry', async () => {
    const h = await createHarness();
    h.updater.downloadUpdate.mockRejectedValueOnce(new Error('private remote details'));
    h.emit('update-available', { version: '0.2.8-rc.2' });
    await h.installUpdate();
    expect(h.getState()).toMatchObject({ status: 'error', message: 'update_download_failed' });
    await h.ipc.get(UPDATE_IPC_CHANNELS.checkForUpdates)?.();
    expect(h.updater.checkForUpdates).toHaveBeenCalledOnce();
    h.emit('update-available', { version: '0.2.8-rc.2' });
    expect(await h.installUpdate()).toBe(true);
    expect(h.updater.downloadUpdate).toHaveBeenCalledTimes(2);
  });

  it('falls back to the OSS feed when the GitHub update check fails', async () => {
    const h = await createHarness(
      true,
      'https://oss.example.com/releases/windows/x64'
    );
    h.updater.checkForUpdates
      .mockRejectedValueOnce(new Error('github unavailable'))
      .mockResolvedValueOnce({ isUpdateAvailable: true });

    await h.ipc.get(UPDATE_IPC_CHANNELS.checkForUpdates)?.();

    expect(h.updater.setFeedURL).toHaveBeenNthCalledWith(1, {
      provider: 'github',
      owner: 'sherlockirene',
      repo: 'ai-interviewer-desktop',
      releaseType: 'release',
    });
    expect(h.updater.setFeedURL).toHaveBeenNthCalledWith(2, {
      provider: 'generic',
      url: 'https://oss.example.com/releases/windows/x64',
    });
    expect(h.updater.checkForUpdates).toHaveBeenCalledTimes(2);
  });

  it('checks the source selected in settings and reports it to the renderer', async () => {
    const h = await createHarness(
      true,
      'https://oss.example.com/releases/windows/x64'
    );

    await h.ipc.get(UPDATE_IPC_CHANNELS.setSource)?.('oss');
    expect(await h.ipc.get(UPDATE_IPC_CHANNELS.getSource)?.()).toBe('oss');
    await h.ipc.get(UPDATE_IPC_CHANNELS.checkForUpdates)?.();

    expect(h.updater.setFeedURL).toHaveBeenCalledWith({
      provider: 'generic',
      url: 'https://oss.example.com/releases/windows/x64',
    });
    expect(h.updater.checkForUpdates).toHaveBeenCalledOnce();
    h.emit('update-available', { version: '0.2.8-rc.2' });
    expect(await h.installUpdate()).toBe(true);
    expect(h.updater.downloadUpdate).toHaveBeenCalledOnce();
  });

  it('publishes an explicit up-to-date state when no update is available', async () => {
    const h = await createHarness();

    await h.ipc.get(UPDATE_IPC_CHANNELS.checkForUpdates)?.();
    h.emit('update-not-available');

    expect(h.getState()).toMatchObject({ status: 'upToDate' });
    expect(h.broadcast).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'upToDate' })
    );
  });

  it('rechecks and downloads the Windows update from OSS after GitHub download fails', async () => {
    const h = await createHarness(
      true,
      'https://oss.example.com/releases/windows/x64'
    );
    await h.ipc.get(UPDATE_IPC_CHANNELS.checkForUpdates)?.();
    h.updater.checkForUpdates.mockClear();
    h.updater.downloadUpdate.mockRejectedValueOnce(
      new Error('github download failed')
    );
    h.updater.checkForUpdates.mockResolvedValueOnce({ isUpdateAvailable: true });
    h.emit('update-available', { version: '0.2.8-rc.2' });

    await h.installUpdate();

    expect(h.updater.setFeedURL).toHaveBeenNthCalledWith(2, {
      provider: 'generic',
      url: 'https://oss.example.com/releases/windows/x64',
    });
    expect(h.updater.checkForUpdates).toHaveBeenCalledOnce();
    expect(h.updater.downloadUpdate).toHaveBeenCalledTimes(2);
  });

  it('keeps the installer ready if cleanup fails and allows another install attempt', async () => {
    const h = await createHarness();
    h.emit('update-downloaded', { version: '0.2.8-rc.2' });
    h.beforeInstall.mockRejectedValueOnce(new Error('cleanup_failed'));
    expect(await h.installUpdate()).toBe(false);
    expect(h.getState().status).toBe('downloaded');
    expect(h.updater.quitAndInstall).not.toHaveBeenCalled();
    expect(await h.installUpdate()).toBe(true);
  });

  it('clamps progress and retains the target version', async () => {
    const h = await createHarness();
    h.emit('update-available', { version: '0.2.8-rc.2' });
    h.emit('download-progress', { percent: 140, transferred: 512, total: 1024 });
    expect(h.getState()).toEqual({ status: 'downloading', percent: 100, transferredBytes: 512, totalBytes: 1024, version: '0.2.8-rc.2', currentVersion: '0.2.8-rc.1' });
  });

  it('disables updater listeners, checks and installs in development mode', async () => {
    const h = await createHarness(false);
    await h.ipc.get(UPDATE_IPC_CHANNELS.checkForUpdates)?.();
    expect(await h.installUpdate()).toBe(false);
    expect(h.updater.on).not.toHaveBeenCalled();
    expect(h.schedule).not.toHaveBeenCalled();
    expect(h.updater.checkForUpdates).not.toHaveBeenCalled();
  });
});
