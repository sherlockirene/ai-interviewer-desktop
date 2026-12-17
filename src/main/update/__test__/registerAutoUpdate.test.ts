// Unit tests for main-process auto-update orchestration.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { app } from 'electron';

import type { Logger } from 'lib/logger/Logger';
import { registerAutoUpdate } from '../registerAutoUpdate';
import { isWindowsQuitRequested, setWindowsQuitRequested } from '../../lifecycle/windowsQuitIntent';
import type { UpdateState } from 'shared/update/types';

// Mock app.exit for testing the default quitApp; vitest runs in Node.js where
// the Electron app module lacks the exit method at runtime (types-only).
vi.mock('electron', async () => {
  const actual = await vi.importActual<typeof import('electron')>('electron');
  return {
    ...actual,
    app: {
      ...actual.app,
      exit: vi.fn(),
      quit: vi.fn(),
      getVersion: vi.fn(() => '0.1.0'),
    },
    ipcMain: {
      ...actual.ipcMain,
      handle: vi.fn(),
    },
  };
});

type UpdaterEvent =
  | 'checking-for-update'
  | 'update-available'
  | 'download-progress'
  | 'update-not-available'
  | 'update-downloaded'
  | 'error';

type UpdaterHandler = (...args: unknown[]) => void;

type UpdaterMock = {
  autoDownload: boolean;
  forceDevUpdateConfig?: boolean;
  autoInstallOnAppQuit?: boolean;
  setFeedURL: ReturnType<typeof vi.fn>;
  checkForUpdates: ReturnType<typeof vi.fn>;
  downloadUpdate: ReturnType<typeof vi.fn>;
  quitAndInstall: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
  emit: (event: UpdaterEvent, ...args: unknown[]) => void;
};

const HOST_ARCH = process.arch === 'arm64' ? 'arm64' : 'x64';

const createUpdaterMock = (): UpdaterMock => {
  const handlers = new Map<UpdaterEvent, UpdaterHandler>();
  return {
    autoDownload: false,
    autoInstallOnAppQuit: true,
    setFeedURL: vi.fn(),
    checkForUpdates: vi.fn().mockResolvedValue(undefined),
    downloadUpdate: vi.fn().mockResolvedValue(undefined),
    quitAndInstall: vi.fn(),
    on: vi.fn((event: UpdaterEvent, handler: UpdaterHandler) => {
      handlers.set(event, handler);
      return undefined;
    }),
    emit: (event: UpdaterEvent, ...args: unknown[]) => {
      const handler = handlers.get(event);
      if (handler) {
        handler(...args);
      }
    },
  };
};

const createLoggerMock = (): Logger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

describe('registerAutoUpdate', () => {
  let updater: UpdaterMock;
  let logger: Logger;
  let schedule: ReturnType<typeof vi.fn>;
  let broadcastState: ReturnType<typeof vi.fn>;
  let registerGetStateHandler: ReturnType<typeof vi.fn>;
  let registerInstallHandler: ReturnType<typeof vi.fn>;
  let setAppVersion: ReturnType<typeof vi.fn>;
  let openExternalUrl: ReturnType<typeof vi.fn>;
  let extractAndReveal: ReturnType<typeof vi.fn>;
  let getCachedDownloadVersion: ReturnType<typeof vi.fn>;
  let setCachedDownloadVersion: ReturnType<typeof vi.fn>;
  let clearCachedDownloadVersion: ReturnType<typeof vi.fn>;
  let openInFinder: ReturnType<typeof vi.fn>;
  let quitApp: ReturnType<typeof vi.fn>;
  let stageDmgToTmp: ReturnType<typeof vi.fn>;
  let downloadDmg: ReturnType<typeof vi.fn>;
  let checkDmgExists: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    updater = createUpdaterMock();
    logger = createLoggerMock();
    schedule = vi.fn();
    broadcastState = vi.fn();
    registerGetStateHandler = vi.fn();
    registerInstallHandler = vi.fn();
    setAppVersion = vi.fn();
    openExternalUrl = vi.fn().mockResolvedValue(undefined);
    extractAndReveal = vi.fn().mockResolvedValue(undefined);
    getCachedDownloadVersion = vi.fn().mockReturnValue(null);
    setCachedDownloadVersion = vi.fn();
    clearCachedDownloadVersion = vi.fn();
    openInFinder = vi.fn().mockResolvedValue('');
    quitApp = vi.fn();
    stageDmgToTmp = vi.fn().mockReturnValue('/tmp/ai-interviewer-v0.0.1-mac-x64.dmg');
    downloadDmg = vi.fn().mockImplementation(
      (_url: string, _dest: string, onProgress?: (percent: number, transferred: number, total: number) => void) => {
        onProgress?.(50, 500, 1000);
        onProgress?.(100, 1000, 1000);
        return Promise.resolve();
      }
    );
    checkDmgExists = vi.fn().mockReturnValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('skips auto update in development mode when dev-update is disabled', () => {
    registerAutoUpdate({
      logger,
      updater,
      isDev: true,
      isPackaged: true,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    expect(updater.on).not.toHaveBeenCalled();
    expect(schedule).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith('[update] disabled in dev mode');
  });

  it('skips auto update when app is not packaged and dev-update is disabled', () => {
    registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: false,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    expect(updater.on).not.toHaveBeenCalled();
    expect(schedule).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      '[update] disabled because app is not packaged'
    );
  });

  it('registers listeners and schedules update check in production', () => {
    registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      schedule,
      checkDelayMs: 1500,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    expect(updater.autoDownload).toBe(false);
    expect(updater.autoInstallOnAppQuit).toBe(true);
    expect(updater.on).toHaveBeenCalledTimes(6);
    expect(schedule).toHaveBeenCalledWith(expect.any(Function), 1500);
  });

  it('enables updater in development when dev-update mode is requested', () => {
    registerAutoUpdate({
      logger,
      updater,
      isDev: true,
      isPackaged: false,
      devUpdateEnabled: true,
      devAppVersion: '0.0.1',
      setAppVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    expect(setAppVersion).toHaveBeenCalledWith(
      '0.0.1',
      expect.objectContaining({
        checkForUpdates: expect.any(Function),
      })
    );
    expect(updater.forceDevUpdateConfig).toBe(true);
    expect(updater.autoInstallOnAppQuit).toBe(true);
    expect(updater.on).toHaveBeenCalledTimes(6);
    expect(schedule).toHaveBeenCalledTimes(1);
  });

  it('publishes download progress in development mode', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: true,
      isPackaged: false,
      devUpdateEnabled: true,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('download-progress', {
      percent: 42.4,
      transferred: 42,
      total: 100,
    });

    expect(broadcastState).toHaveBeenLastCalledWith({
      status: 'downloading',
      currentVersion: '0.1.0',
      percent: 42,
      transferredBytes: 42,
      totalBytes: 100,
    } satisfies UpdateState);
    expect(autoUpdate.getState()).toEqual({
      status: 'downloading',
      currentVersion: '0.1.0',
      percent: 42,
      transferredBytes: 42,
      totalBytes: 100,
    });
  });

  it('calls quitAndInstall in packaged mode when update is downloaded and signing is developer-id', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'developer-id',
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-downloaded', { version: '0.1.1' });

    expect(autoUpdate.installUpdate()).toBe(true);
    expect(updater.quitAndInstall).toHaveBeenCalled();
  });

  it('calls quitAndInstall in dev-update mode when update is downloaded and signing is developer-id', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: true,
      isPackaged: false,
      devUpdateEnabled: true,
      signingMode: 'developer-id',
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-downloaded', { version: '0.1.1' });

    expect(autoUpdate.installUpdate()).toBe(true);
    expect(updater.quitAndInstall).toHaveBeenCalled();
  });

  it('keeps downloaded state stable when updater emits later noise in packaged mode', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-downloaded', { version: '0.1.1' });
    updater.emit('error', new Error('squirrel_noise'));
    updater.emit('checking-for-update');
    updater.emit('update-not-available');

    expect(autoUpdate.getState()).toEqual({
      status: 'downloaded',
      currentVersion: '0.1.0',
      version: '0.1.1',
    });
    expect(broadcastState).toHaveBeenLastCalledWith({
      status: 'downloaded',
      currentVersion: '0.1.0',
      version: '0.1.1',
    } satisfies UpdateState);
  });

  it('returns false when install is requested before update is ready', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    const result = autoUpdate.installUpdate();

    expect(result).toBe(false);
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
    expect(openExternalUrl).not.toHaveBeenCalled();
  });

  it('publishes error when download fails', async () => {
    updater.downloadUpdate.mockRejectedValueOnce(new Error('download_failed'));
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'developer-id',
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', { version: '0.2.0' });
    expect(autoUpdate.installUpdate()).toBe(true);

    await Promise.resolve();
    await Promise.resolve();

    expect(autoUpdate.getState()).toEqual({
      status: 'error',
      currentVersion: '0.1.0',
      message: 'download_failed',
    });
  });

  it('broadcasts status changes across checking and error paths', () => {
    registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('checking-for-update');
    updater.emit('update-not-available');
    updater.emit('error', new Error('network_failed'));

    expect(broadcastState).toHaveBeenNthCalledWith(1, { status: 'checking', currentVersion: '0.1.0' });
    expect(broadcastState).toHaveBeenNthCalledWith(2, { status: 'upToDate', currentVersion: '0.1.0' });
    expect(broadcastState).toHaveBeenNthCalledWith(3, {
      status: 'error',
      message: 'network_failed',
      currentVersion: '0.1.0',
    });
  });

  it('checks updates from the source selected in settings', async () => {
    vi.stubEnv('ELECTRON_UPDATE_PROVIDER', 'github');
    let getSource: (() => string) | undefined;
    let setSource: ((source: unknown) => string) | undefined;
    let checkForUpdates: (() => Promise<void> | void) | undefined;
    registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      updateFallbackBaseUrl: 'https://oss.example.com/releases/latest',
      registerGetSourceHandler: handler => {
        getSource = handler;
      },
      registerSetSourceHandler: handler => {
        setSource = handler;
      },
      registerCheckHandler: handler => {
        checkForUpdates = handler;
      },
      schedule,
      broadcastState,
    });

    expect(getSource?.()).toBe('github');
    expect(setSource?.('oss')).toBe('oss');
    await checkForUpdates?.();

    expect(updater.setFeedURL).toHaveBeenCalledWith({
      provider: 'generic',
      url: `https://oss.example.com/releases/latest${HOST_ARCH === 'x64' ? '/x64' : ''}`,
    });
    expect(updater.checkForUpdates).toHaveBeenCalledOnce();
  });

  it('keeps downloaded state when stale updater events arrive later', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-downloaded', { version: '0.1.1' });
    updater.emit('update-not-available');
    updater.emit('checking-for-update');

    expect(autoUpdate.getState()).toEqual({
      status: 'downloaded',
      currentVersion: '0.1.0',
      version: '0.1.1',
    });
    expect(broadcastState).toHaveBeenCalledTimes(1);
    expect(broadcastState).toHaveBeenCalledWith({
      status: 'downloaded',
      currentVersion: '0.1.0',
      version: '0.1.1',
    });
  });

  it('publishes available state when update is found', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', { version: '0.2.0' });

    expect(autoUpdate.getState()).toEqual({
      status: 'available',
      currentVersion: '0.1.0',
      version: '0.2.0',
    });
    expect(broadcastState).toHaveBeenCalledWith({
      status: 'available',
      currentVersion: '0.1.0',
      version: '0.2.0',
    });
  });

  it('starts download when installUpdate is called in available state', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'developer-id',
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', { version: '0.2.0' });
    expect(autoUpdate.getState()).toEqual({ status: 'available', version: '0.2.0', currentVersion: '0.1.0' });

    expect(autoUpdate.installUpdate()).toBe(true);
    expect(updater.downloadUpdate).toHaveBeenCalled();
  });

  it('calls quitAndInstall when signing mode is developer-id in downloaded state', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'developer-id',
      clearCachedDownloadVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-downloaded', { version: '0.2.0' });
    expect(autoUpdate.getState()).toEqual({ status: 'downloaded', version: '0.2.0', currentVersion: '0.1.0' });

    expect(autoUpdate.installUpdate()).toBe(true);
    expect(updater.quitAndInstall).toHaveBeenCalled();
  });

  it('opens DMG in Finder and quits directly in ad-hoc downloaded state', () => {
    // Set up adhocDmgPath via disk fallback on update-available
    checkDmgExists.mockReturnValue(
      `/tmp/ai-interviewer-v0.2.0-mac-${HOST_ARCH}.dmg`
    );

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      checkDmgExists,
      openInFinder,
      quitApp,
      downloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    // update-available with disk hit sets adhocDmgPath and goes to downloaded
    updater.emit('update-available', { version: '0.2.0', files: [{ url: 'https://oss.example.com/releases/v0.2.0/ai-interviewer-v0.2.0-mac.zip' }] });
    expect(autoUpdate.getState()).toEqual({ status: 'downloaded', version: '0.2.0', currentVersion: '0.1.0' });

    expect(autoUpdate.installUpdate()).toBe(true);
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
    // No native confirmation dialog — opens DMG directly
    expect(openInFinder).toHaveBeenCalledWith(
      expect.stringContaining(`ai-interviewer-v0.2.0-mac-${HOST_ARCH}.dmg`)
    );
    const quitCall = schedule.mock.calls.find((c: unknown[]) => c[1] === 500);
    expect(quitCall).toBeDefined();
    (quitCall?.[0] as () => void)?.();
    expect(quitApp).toHaveBeenCalled();
  });

  it('defaults to ad-hoc signing mode when not specified', () => {
    checkDmgExists.mockReturnValue(
      `/tmp/ai-interviewer-v0.2.0-mac-${HOST_ARCH}.dmg`
    );

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      checkDmgExists,
      openInFinder,
      quitApp,
      downloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', { version: '0.2.0', files: [{ url: 'https://oss.example.com/releases/v0.2.0/ai-interviewer-v0.2.0-mac.zip' }] });
    expect(autoUpdate.getState()).toEqual({ status: 'downloaded', version: '0.2.0', currentVersion: '0.1.0' });

    expect(autoUpdate.installUpdate()).toBe(true);
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
    expect(openInFinder).toHaveBeenCalledWith(
      expect.stringContaining(`ai-interviewer-v0.2.0-mac-${HOST_ARCH}.dmg`)
    );
  });

  it('opens DMG in Finder and schedules quit after ad-hoc install (direct, no confirm)', async () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      openInFinder,
      quitApp,
      downloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    // Manual download: available → downloadDmg resolves → downloaded (sets adhocDmgPath)
    updater.emit('update-available', { version: '0.3.0', files: [{ url: 'https://oss.example.com/releases/v0.3.0/ai-interviewer-v0.3.0-mac.zip' }] });
    autoUpdate.installUpdate();
    await Promise.resolve();
    await Promise.resolve();
    expect(autoUpdate.getState()).toEqual({ status: 'downloaded', version: '0.3.0', currentVersion: '0.1.0' });

    // Now click install — opens DMG directly, no confirmation dialog
    expect(autoUpdate.installUpdate()).toBe(true);

    expect(openInFinder).toHaveBeenCalledWith(
      expect.stringContaining(`ai-interviewer-v0.3.0-mac-${HOST_ARCH}.dmg`)
    );
    const quitCall = schedule.mock.calls.find((c: unknown[]) => c[1] === 500);
    expect(quitCall).toBeDefined();
    (quitCall?.[0] as () => void)?.();
    expect(quitApp).toHaveBeenCalled();
  });

  it('does not clear cache on ad-hoc install', () => {
    checkDmgExists.mockReturnValue('/tmp/ai-interviewer-v0.2.0-mac-x64.dmg');

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      checkDmgExists,
      openInFinder,
      quitApp,
      downloadDmg,
      clearCachedDownloadVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', { version: '0.2.0', files: [{ url: 'https://oss.example.com/releases/v0.2.0/ai-interviewer-v0.2.0-mac.zip' }] });
    autoUpdate.installUpdate();

    expect(clearCachedDownloadVersion).not.toHaveBeenCalled();
  });

  it('default quitApp requests graceful shutdown without another confirmation', async () => {
    const exitSpy = vi.spyOn(app, 'exit').mockImplementation(vi.fn());
    const quitSpy = vi.spyOn(app, 'quit').mockImplementation(vi.fn());
    setWindowsQuitRequested(false);

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      openInFinder,
      // quitApp NOT passed — test the default behavior
      downloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    // Go through full download flow so adhocDmgPath is set
    updater.emit('update-available', {
      version: '0.3.0',
      files: [{ url: 'https://oss.example.com/releases/v0.3.0/ai-interviewer-v0.3.0-mac.zip' }],
    });
    autoUpdate.installUpdate(); // triggers downloadDmg → resolves → adhocDmgPath set
    await Promise.resolve();
    await Promise.resolve();
    expect(autoUpdate.getState()).toEqual({ status: 'downloaded', version: '0.3.0', currentVersion: '0.1.0' });

    // Now click install → opens DMG directly, no confirm → schedule quit
    autoUpdate.installUpdate();

    // Default quitApp is scheduled with 500ms delay
    const quitCall = schedule.mock.calls.find(
      (c: unknown[]) => c[1] === 500
    );
    expect(quitCall).toBeDefined();
    (quitCall?.[0] as () => void)?.();

    expect(quitSpy).toHaveBeenCalledOnce();
    expect(exitSpy).not.toHaveBeenCalled();
    expect(isWindowsQuitRequested()).toBe(true);
    setWindowsQuitRequested(false);
    quitSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('downloads DMG manually when installUpdate is called in ad-hoc available state', () => {
    const manualDownloadDmg = vi.fn().mockResolvedValue(undefined);

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      downloadDmg: manualDownloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    // electron-updater resolves relative URLs → files[0].url is absolute
    updater.emit('update-available', {
      version: '0.2.0',
      files: [{ url: 'https://oss.example.com/releases/v0.2.0/ai-interviewer-v0.2.0-mac.zip' }],
    });
    expect(autoUpdate.getState()).toEqual({ status: 'available', version: '0.2.0', currentVersion: '0.1.0' });

    expect(autoUpdate.installUpdate()).toBe(true);
    // Should NOT use electron-updater's download
    expect(updater.downloadUpdate).not.toHaveBeenCalled();
    // Should download DMG (ZIP URL → .dmg)
    expect(manualDownloadDmg).toHaveBeenCalledWith(
      'https://oss.example.com/releases/v0.2.0/ai-interviewer-v0.2.0-mac.dmg',
      expect.stringContaining(`ai-interviewer-v0.2.0-mac-${HOST_ARCH}.dmg`),
      expect.any(Function)
    );
  });

  it('resolves relative DMG URL against feed base URL in available state', () => {
    const manualDownloadDmg = vi.fn().mockResolvedValue(undefined);

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      updateDownloadUrl: 'https://oss.example.com/releases/latest',
      downloadDmg: manualDownloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    // electron-updater provides the raw relative URL from latest-mac.yml
    updater.emit('update-available', {
      version: '0.3.0',
      files: [{ url: '../v0.3.0/ai-interviewer-v0.3.0-mac.zip' }],
    });
    expect(autoUpdate.getState()).toEqual({ status: 'available', version: '0.3.0', currentVersion: '0.1.0' });

    autoUpdate.installUpdate();

    // Relative URL resolved against feed base → absolute DMG URL
    expect(manualDownloadDmg).toHaveBeenCalledWith(
      'https://oss.example.com/releases/v0.3.0/ai-interviewer-v0.3.0-mac.dmg',
      expect.stringContaining(`ai-interviewer-v0.3.0-mac-${HOST_ARCH}.dmg`),
      expect.any(Function)
    );
    // Should NOT call updater.downloadUpdate
    expect(updater.downloadUpdate).not.toHaveBeenCalled();
  });

  it('isolates Intel ad-hoc downloads by architecture', () => {
    const manualDownloadDmg = vi.fn().mockResolvedValue(undefined);

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      runtimeArch: 'x64',
      updateDownloadUrl: 'https://oss.example.com/releases/latest/x64',
      downloadDmg: manualDownloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', {
      version: '0.3.0',
      files: [
        {
          url: '../../v0.3.0/ai-interviewer-v0.3.0-mac-x64.zip',
        },
      ],
    });
    autoUpdate.installUpdate();

    expect(manualDownloadDmg).toHaveBeenCalledWith(
      'https://oss.example.com/releases/v0.3.0/ai-interviewer-v0.3.0-mac-x64.dmg',
      expect.stringContaining('ai-interviewer-v0.3.0-mac-x64.dmg'),
      expect.any(Function)
    );
  });

  it('selects the current architecture from the combined GitHub Mac feed', () => {
    const manualDownloadDmg = vi.fn().mockResolvedValue(undefined);
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      runtimeArch: 'x64',
      downloadDmg: manualDownloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });
    updater.emit('update-available', {
      version: '0.3.0',
      files: [
        { url: 'https://releases.example.com/mac-arm64.zip' },
        { url: 'https://releases.example.com/ai-interviewer-v0.3.0-mac-x64.zip' },
      ],
    });

    autoUpdate.installUpdate();

    expect(manualDownloadDmg).toHaveBeenCalledWith(
      'https://releases.example.com/ai-interviewer-v0.3.0-mac-x64.dmg',
      expect.stringContaining('ai-interviewer-v0.3.0-mac-x64.dmg'),
      expect.any(Function)
    );
  });

  it('downloads the same Mac DMG from OSS if the GitHub asset is unavailable', async () => {
    const manualDownloadDmg = vi
      .fn()
      .mockRejectedValueOnce(new Error('github unavailable'))
      .mockResolvedValueOnce(undefined);
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      updateFallbackBaseUrl: 'https://oss.example.com/releases/latest',
      downloadDmg: manualDownloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });
    const version = '0.3.0';

    updater.emit('update-available', {
      version,
      files: [
        {
          url: `https://github.com/sherlockirene/ai-interviewer-desktop/releases/download/v${version}/ai-interviewer-v${version}-mac-${HOST_ARCH}.zip`,
        },
      ],
    });
    autoUpdate.installUpdate();
    await vi.waitFor(() => expect(manualDownloadDmg).toHaveBeenCalledTimes(2));

    expect(manualDownloadDmg.mock.calls[1][0]).toBe(
      `https://oss.example.com/releases/v${version}/ai-interviewer-v${version}-mac-${HOST_ARCH}.dmg`
    );
    await vi.waitFor(() =>
      expect(autoUpdate.getState().status).toBe('downloaded')
    );
  });

  it('downloads the Mac DMG from the source selected in settings', async () => {
    const manualDownloadDmg = vi.fn().mockResolvedValue(undefined);
    let setSource: ((source: unknown) => string) | undefined;
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      updateFallbackBaseUrl: 'https://oss.example.com/releases/latest',
      downloadDmg: manualDownloadDmg,
      registerSetSourceHandler: handler => {
        setSource = handler;
      },
      schedule,
      broadcastState,
    });
    const version = '0.3.1';
    setSource?.('oss');

    updater.emit('update-available', {
      version,
      files: [
        {
          url: `https://github.com/sherlockirene/ai-interviewer-desktop/releases/download/v${version}/ai-interviewer-v${version}-mac-${HOST_ARCH}.zip`,
        },
      ],
    });
    autoUpdate.installUpdate();

    expect(manualDownloadDmg).toHaveBeenCalledWith(
      `https://oss.example.com/releases/v${version}/ai-interviewer-v${version}-mac-${HOST_ARCH}.dmg`,
      expect.stringContaining(`ai-interviewer-v${version}-mac-${HOST_ARCH}.dmg`),
      expect.any(Function)
    );
  });

  it('checks GitHub first and retries the update check from OSS', async () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      updateFallbackBaseUrl: 'https://oss.example.com/releases/latest',
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });
    updater.checkForUpdates
      .mockRejectedValueOnce(new Error('github unavailable'))
      .mockResolvedValueOnce({ isUpdateAvailable: true });

    schedule.mock.calls[0][0]();
    await vi.waitFor(() => expect(updater.checkForUpdates).toHaveBeenCalledTimes(2));

    expect(updater.setFeedURL).toHaveBeenNthCalledWith(1, {
      provider: 'github',
      owner: 'sherlockirene',
      repo: 'ai-interviewer-desktop',
      releaseType: 'release',
    });
    expect(updater.setFeedURL).toHaveBeenNthCalledWith(2, {
      provider: 'generic',
      url: `https://oss.example.com/releases/latest${HOST_ARCH === 'x64' ? '/x64' : ''}`,
    });
    expect(autoUpdate.getState().status).toBe('idle');
  });

  it('publishes downloaded state and caches version after manual DMG download succeeds', async () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      downloadDmg,
      setCachedDownloadVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', {
      version: '0.2.0',
      files: [{ url: 'https://oss.example.com/releases/v0.2.0/ai-interviewer-v0.2.0-mac.zip' }],
    });
    expect(autoUpdate.installUpdate()).toBe(true);

    // downloadDmg mock resolves → state should become downloaded
    await Promise.resolve();
    await Promise.resolve();

    expect(autoUpdate.getState()).toEqual({ status: 'downloaded', version: '0.2.0', currentVersion: '0.1.0' });
    expect(setCachedDownloadVersion).toHaveBeenCalledWith('0.2.0');
  });

  it('returns to available state when manual DMG download fails', async () => {
    const failingDownloadDmg = vi.fn().mockRejectedValue(new Error('network error'));

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      downloadDmg: failingDownloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', {
      version: '0.2.0',
      files: [{ url: 'https://oss.example.com/releases/v0.2.0/ai-interviewer-v0.2.0-mac.zip' }],
    });
    expect(autoUpdate.installUpdate()).toBe(true);

    await Promise.resolve();
    await Promise.resolve();

    // Should go back to available (not error) so user can retry
    expect(autoUpdate.getState()).toEqual({ status: 'available', version: '0.2.0', currentVersion: '0.1.0' });
  });

  it('uses updater.downloadUpdate in developer-id available state', () => {
    registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'developer-id',
      downloadDmg,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', { version: '0.2.0' });
    // installUpdate triggers updater.downloadUpdate for developer-id
    // (tested in "starts download when installUpdate is called in available state")
    // This test verifies downloadDmg is NOT used for developer-id
    expect(downloadDmg).not.toHaveBeenCalled();
  });

  it('publishes download progress in production mode', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('download-progress', {
      percent: 55.7,
      transferred: 557,
      total: 1000,
    });

    expect(broadcastState).toHaveBeenCalledWith({
      status: 'downloading',
      currentVersion: '0.1.0',
      percent: 56,
      transferredBytes: 557,
      totalBytes: 1000,
    });
    expect(autoUpdate.getState()).toEqual({
      status: 'downloading',
      currentVersion: '0.1.0',
      percent: 56,
      transferredBytes: 557,
      totalBytes: 1000,
    });
  });

  it('extracts version from event info object in update-downloaded', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'developer-id',
      setCachedDownloadVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-downloaded', { version: '0.3.0' });

    expect(autoUpdate.getState()).toEqual({
      status: 'downloaded',
      currentVersion: '0.1.0',
      version: '0.3.0',
    });
    expect(setCachedDownloadVersion).toHaveBeenCalledWith('0.3.0');
  });

  it('publishes downloaded state when cached version matches available update', () => {
    getCachedDownloadVersion.mockReturnValue('0.2.0');
    checkDmgExists.mockReturnValue('/tmp/ai-interviewer-v0.2.0-mac-x64.dmg');

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      getCachedDownloadVersion,
      checkDmgExists,
      setCachedDownloadVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', { version: '0.2.0' });

    expect(autoUpdate.getState()).toEqual({
      status: 'downloaded',
      currentVersion: '0.1.0',
      version: '0.2.0',
    });
    expect(updater.downloadUpdate).not.toHaveBeenCalled();
  });

  it('falls back to available when cached version matches but DMG file is missing from disk', () => {
    getCachedDownloadVersion.mockReturnValue('0.2.0'); // cache hit
    checkDmgExists.mockReturnValue(null); // disk miss — file was cleaned by system

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      getCachedDownloadVersion,
      checkDmgExists,
      clearCachedDownloadVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', { version: '0.2.0' });

    // Must NOT go to downloaded — cache is stale, file is gone
    expect(autoUpdate.getState()).toEqual({
      status: 'available',
      currentVersion: '0.1.0',
      version: '0.2.0',
    });
    // Must clean up the stale cache
    expect(clearCachedDownloadVersion).toHaveBeenCalled();
    // Must verify disk before trusting cache
    expect(checkDmgExists).toHaveBeenCalledWith('0.2.0', HOST_ARCH);
  });

  it('publishes available state when cached version differs from available update', () => {
    getCachedDownloadVersion.mockReturnValue('0.1.0');

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      getCachedDownloadVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', { version: '0.2.0' });

    expect(autoUpdate.getState()).toEqual({
      status: 'available',
      currentVersion: '0.1.0',
      version: '0.2.0',
    });
  });

  it('skips to downloaded state when DMG already exists on disk (cache miss, disk hit)', () => {
    getCachedDownloadVersion.mockReturnValue(null); // cache miss
    checkDmgExists.mockReturnValue('/tmp/ai-interviewer-v0.2.0-mac-x64.dmg'); // disk hit

    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'ad-hoc',
      checkDmgExists,
      getCachedDownloadVersion,
      setCachedDownloadVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-available', {
      version: '0.2.0',
      files: [{ url: 'https://oss.example.com/releases/v0.2.0/ai-interviewer-v0.2.0-mac.zip' }],
    });

    // Should skip directly to downloaded
    expect(autoUpdate.getState()).toEqual({ status: 'downloaded', version: '0.2.0', currentVersion: '0.1.0' });
    expect(checkDmgExists).toHaveBeenCalledWith('0.2.0', HOST_ARCH);
    // Should persist the version to cache so next restart hits cache first
    expect(setCachedDownloadVersion).toHaveBeenCalledWith('0.2.0');
  });

  it('clears cached download version on install', () => {
    const autoUpdate = registerAutoUpdate({
      logger,
      updater,
      isDev: false,
      isPackaged: true,
      signingMode: 'developer-id',
      clearCachedDownloadVersion,
      schedule,
      broadcastState,
      registerGetStateHandler,
      registerInstallHandler,
    });

    updater.emit('update-downloaded', { version: '0.2.0' });
    autoUpdate.installUpdate();

    expect(clearCachedDownloadVersion).toHaveBeenCalled();
  });
});
