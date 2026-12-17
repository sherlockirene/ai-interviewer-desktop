// Main-process auto-update bootstrap with environment guards.
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BrowserWindow, app, ipcMain, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { valid as validSemver } from 'semver';

import type { Logger } from 'lib/logger/Logger';
import { UPDATE_IPC_CHANNELS } from 'shared/update/ipc';
import type { UpdateSource, UpdateState } from 'shared/update/types';
import { setWindowsQuitRequested } from '../lifecycle/windowsQuitIntent';
import {
  GITHUB_UPDATE_FEED,
  createUpdateSourceFailover,
  resolveMacFallbackArtifactUrl,
  resolveMacFallbackFeedUrl,
} from './updateSourceFailover';

type UpdaterEvent =
  | 'checking-for-update'
  | 'update-available'
  | 'download-progress'
  | 'update-not-available'
  | 'update-downloaded'
  | 'error';

type UpdaterLike = {
  autoDownload: boolean;
  autoInstallOnAppQuit?: boolean;
  forceDevUpdateConfig?: boolean;
  setFeedURL: (
    options: import('./updateSourceFailover').UpdateFeedOptions
  ) => void;
  checkForUpdates: () => Promise<unknown>;
  downloadUpdate: () => Promise<unknown>;
  quitAndInstall: () => void;
  on: (event: UpdaterEvent, handler: (...args: unknown[]) => void) => void;
};

type UpdaterVersionOverrideTarget = UpdaterLike & {
  app?: {
    version?: string;
  };
  currentVersion?: string;
};

type RegisterAutoUpdateInput = {
  logger: Logger;
  isDev?: boolean;
  isPackaged?: boolean;
  updater?: UpdaterLike;
  devUpdateEnabled?: boolean;
  devAppVersion?: string;
  checkDelayMs?: number;
  schedule?: (task: () => void, delayMs: number) => void;
  broadcastState?: (state: UpdateState) => void;
  setAppVersion?: (
    version: string,
    updater: UpdaterVersionOverrideTarget
  ) => void;
  updateDownloadUrl?: string;
  /** Base OSS URL used only if the official GitHub source is unreachable. */
  updateFallbackBaseUrl?: string;
  openExternalUrl?: (url: string) => Promise<void>;
  /** Code signing mode. 'developer-id' uses Squirrel.Mac automatic install via quitAndInstall. 'ad-hoc' opens the downloaded DMG in Finder for manual drag-to-install. Defaults to APPLE_SIGNING_MODE env var, falling back to 'ad-hoc'. */
  signingMode?: 'developer-id' | 'ad-hoc';
  /** Architecture of this packaged app, used to isolate release caches. */
  runtimeArch?: 'arm64' | 'x64';
  /** Open a file path in the system file manager (Finder on macOS). */
  openInFinder?: (path: string) => Promise<string>;
  /** Quit the application. */
  quitApp?: () => void;
  /** Download a file from URL to a local path, with progress callback. */
  downloadDmg?: (
    url: string,
    destPath: string,
    onProgress?: (percent: number, transferred: number, total: number) => void
  ) => Promise<void>;
  /** Check if a DMG for the given version exists on disk. Returns the path if found, null otherwise. Fallback when JSON cache is empty. */
  checkDmgExists?: (version: string, arch: 'arm64' | 'x64') => string | null;
  /** Returns the version that was previously downloaded and cached, or null. */
  getCachedDownloadVersion?: () => string | null;
  /** Persists that a version has been downloaded, to skip re-download on restart. */
  setCachedDownloadVersion?: (version: string) => void;
  /** Clears the cached download record (called after install). */
  clearCachedDownloadVersion?: () => void;
  registerGetStateHandler?: (
    handler: () => Promise<UpdateState> | UpdateState
  ) => void;
  registerInstallHandler?: (handler: () => Promise<boolean> | boolean) => void;
  registerGetSourceHandler?: (handler: () => UpdateSource) => void;
  registerSetSourceHandler?: (
    handler: (source: unknown) => UpdateSource
  ) => void;
  registerCheckHandler?: (handler: () => Promise<void> | void) => void;
};

const DEFAULT_CHECK_DELAY_MS = 3000;
const createBroadcastState = () => (state: UpdateState) => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(UPDATE_IPC_CHANNELS.stateChanged, state);
  }
};

type RegisterAutoUpdateResult = {
  getState: () => UpdateState;
  installUpdate: () => boolean;
};

export const registerAutoUpdate = ({
  logger,
  isDev = process.env.NODE_ENV === 'development',
  isPackaged = app.isPackaged,
  updater = autoUpdater,
  devUpdateEnabled = process.env.ELECTRON_UPDATE_DEV === '1',
  devAppVersion = process.env.ELECTRON_UPDATE_DEV_APP_VERSION,
  signingMode = (process.env.APPLE_SIGNING_MODE as 'developer-id' | 'ad-hoc') ||
    'ad-hoc',
  runtimeArch = process.arch === 'arm64' ? 'arm64' : 'x64',
  openInFinder = async path => {
    const { shell } = await import('electron');
    return shell.openPath(path);
  },
  quitApp = () => {
    setWindowsQuitRequested(true);
    app.quit();
  },
  downloadDmg = async (url, destPath, onProgress) => {
    const { get } = await import('node:https');
    const { createWriteStream } = await import('node:fs');
    return new Promise<void>((resolve, reject) => {
      const follow = (
        currentUrl: string,
        maxRedirects: number,
        cb: (res: import('node:http').IncomingMessage) => void
      ) => {
        if (maxRedirects <= 0) {
          reject(new Error('too many redirects'));
          return;
        }
        get(currentUrl, res => {
          if (
            res.statusCode &&
            res.statusCode >= 300 &&
            res.statusCode < 400 &&
            res.headers.location
          ) {
            follow(res.headers.location, maxRedirects - 1, cb);
          } else if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}`));
          } else {
            cb(res);
          }
        }).on('error', reject);
      };
      follow(url, 5, res => {
        const total =
          Number.parseInt(res.headers['content-length'] ?? '0', 10) || 0;
        let transferred = 0;
        const file = createWriteStream(destPath);
        res.on('data', (chunk: Buffer) => {
          transferred += chunk.length;
          if (total > 0) {
            onProgress?.(
              Math.round((transferred / total) * 100),
              transferred,
              total
            );
          }
        });
        res.pipe(file);
        file.on('finish', () => resolve());
        file.on('error', reject);
      });
    });
  },
  getCachedDownloadVersion = () => {
    try {
      const data = readFileSync(
        join(app.getPath('userData'), 'update-state.json'),
        'utf-8'
      );
      return JSON.parse(data).downloadedVersion || null;
    } catch {
      return null;
    }
  },
  setCachedDownloadVersion = (version: string) => {
    try {
      writeFileSync(
        join(app.getPath('userData'), 'update-state.json'),
        JSON.stringify({ downloadedVersion: version })
      );
    } catch {
      /* best-effort */
    }
  },
  checkDmgExists = (version, arch) => {
    const dmgPath = join(
      tmpdir(),
      `ai-interviewer-v${version}-mac-${arch}.dmg`
    );
    return existsSync(dmgPath) ? dmgPath : null;
  },
  clearCachedDownloadVersion = () => {
    try {
      unlinkSync(join(app.getPath('userData'), 'update-state.json'));
    } catch {
      /* already gone */
    }
  },
  checkDelayMs = DEFAULT_CHECK_DELAY_MS,
  broadcastState = createBroadcastState(),
  setAppVersion = (version, updaterTarget) => {
    if (!validSemver(version)) {
      throw new Error(`invalid dev app version: ${version}`);
    }
    if (updaterTarget.app) {
      Object.defineProperty(updaterTarget.app, 'version', {
        configurable: true,
        enumerable: true,
        get: () => version,
      });
    }
    Object.defineProperty(updaterTarget, 'currentVersion', {
      configurable: true,
      enumerable: true,
      writable: true,
      value: version,
    });
  },
  updateDownloadUrl = process.env.ELECTRON_UPDATE_DOWNLOAD_URL?.trim() ??
    process.env.ELECTRON_UPDATE_BASE_URL?.trim(),
  updateFallbackBaseUrl = process.env.ELECTRON_UPDATE_BASE_URL?.trim(),
  openExternalUrl,
  registerGetStateHandler = handler => {
    ipcMain.handle(UPDATE_IPC_CHANNELS.getState, handler);
  },
  registerInstallHandler = handler => {
    ipcMain.handle(UPDATE_IPC_CHANNELS.installUpdate, handler);
  },
  registerCheckHandler = handler => {
    ipcMain.handle(UPDATE_IPC_CHANNELS.checkForUpdates, handler);
  },
  registerGetSourceHandler = handler => {
    ipcMain.handle(UPDATE_IPC_CHANNELS.getSource, () => handler());
  },
  registerSetSourceHandler = handler => {
    ipcMain.handle(UPDATE_IPC_CHANNELS.setSource, (_event, source) =>
      handler(source)
    );
  },
  schedule = (task, delayMs) => {
    setTimeout(task, delayMs);
  },
}: RegisterAutoUpdateInput): RegisterAutoUpdateResult => {
  const openExternal =
    openExternalUrl ??
    (url =>
      shell?.openExternal?.(url) ??
      Promise.reject(new Error('shell.openExternal not available')));
  const shouldRunDevUpdate = isDev && devUpdateEnabled;
  let currentState: UpdateState = { status: 'idle' };
  let adhocDmgPath = '';
  let availableDmgUrl = '';
  const fallbackFeedUrl = updateFallbackBaseUrl
    ? resolveMacFallbackFeedUrl(updateFallbackBaseUrl, runtimeArch)
    : undefined;
  const updateSources =
    process.env.ELECTRON_UPDATE_PROVIDER === 'generic' || !fallbackFeedUrl
      ? null
      : createUpdateSourceFailover({ updater, fallbackFeedUrl });
  let selectedSource: UpdateSource =
    process.env.ELECTRON_UPDATE_PROVIDER === 'generic' ? 'oss' : 'github';
  let updateOperationInFlight = false;

  const getStateSummary = (state: UpdateState) => {
    if (state.status === 'downloading') {
      return {
        status: state.status,
        percent: state.percent,
        version: state.version,
      };
    }
    if (state.status === 'downloaded') {
      return {
        status: state.status,
        version: state.version,
      };
    }
    if (state.status === 'error') {
      return {
        status: state.status,
        message: state.message,
      };
    }
    return {
      status: state.status,
    };
  };

  const publishState = (state: UpdateState) => {
    // Always include current app version so the UI can show current → new version.
    const enriched: UpdateState = {
      ...state,
      currentVersion: app.getVersion(),
    };
    if (
      currentState.status === 'downloaded' &&
      enriched.status === 'checking'
    ) {
      logger.info('[update] stale state ignored', {
        currentState: getStateSummary(currentState),
        nextState: getStateSummary(enriched),
      });
      return;
    }
    if (currentState.status === 'downloaded' && enriched.status === 'idle') {
      logger.info('[update] stale state ignored', {
        currentState: getStateSummary(currentState),
        nextState: getStateSummary(enriched),
      });
      return;
    }
    if (
      currentState.status === 'downloaded' &&
      enriched.status === 'upToDate'
    ) {
      logger.info('[update] stale state ignored', {
        currentState: getStateSummary(currentState),
        nextState: getStateSummary(enriched),
      });
      return;
    }
    const previousState = currentState;
    currentState = enriched;
    logger.info('[update] state changed', {
      from: getStateSummary(previousState),
      to: getStateSummary(enriched),
      mode: shouldRunDevUpdate ? 'dev' : 'packaged',
    });
    broadcastState(enriched);
  };

  const checkForUpdates = async (): Promise<unknown> => {
    if (selectedSource === 'oss' && !fallbackFeedUrl) {
      publishState({
        status: 'error',
        message: 'update_oss_source_unavailable',
      });
      return;
    }
    updateOperationInFlight = true;
    try {
      const result = await (updateSources
        ? updateSources.checkForUpdates(selectedSource)
        : updater.checkForUpdates());
      if (updateSources && updateSources.activeSource !== selectedSource) {
        logger.warn(
          '[update] selected update source unavailable; backup feed used'
        );
      }
      return result;
    } catch {
      if (currentState.status !== 'downloaded') {
        publishState({ status: 'error', message: 'update_check_failed' });
      }
      throw new Error('update_check_failed');
    } finally {
      updateOperationInFlight = false;
    }
  };

  const downloadManualDmg = async (
    version: string,
    dmgPath: string,
    onProgress: (percent: number, transferred: number, total: number) => void
  ): Promise<void> => {
    const ossDmgUrl = resolveMacFallbackArtifactUrl(
      fallbackFeedUrl,
      version,
      runtimeArch
    );
    const preferredDmgUrl =
      selectedSource === 'oss'
        ? (ossDmgUrl ?? availableDmgUrl)
        : availableDmgUrl;
    const backupDmgUrl = selectedSource === 'oss' ? availableDmgUrl : ossDmgUrl;
    try {
      await downloadDmg(preferredDmgUrl, dmgPath, onProgress);
    } catch (primaryError) {
      if (!backupDmgUrl || backupDmgUrl === preferredDmgUrl) {
        throw primaryError;
      }
      logger.warn('[update] preferred DMG download failed; trying backup');
      await downloadDmg(backupDmgUrl, dmgPath, onProgress);
    }
  };

  const installUpdate = (): boolean => {
    if (currentState.status === 'available') {
      const version = currentState.version ?? '';
      if (signingMode === 'ad-hoc') {
        // Ad-hoc: manually download DMG to tmp with progress, bypassing electron-updater.
        const dmgPath = join(
          tmpdir(),
          `ai-interviewer-v${version}-mac-${runtimeArch}.dmg`
        );
        downloadManualDmg(version, dmgPath, (percent, transferred, total) => {
          publishState({
            status: 'downloading',
            percent,
            transferredBytes: transferred,
            totalBytes: total,
            version,
          });
        })
          .then(() => {
            adhocDmgPath = dmgPath;
            if (version) {
              setCachedDownloadVersion(version);
            }
            logger.info('[update] DMG downloaded to tmp', { dmgPath });
            publishState({ status: 'downloaded', version });
          })
          .catch(() => {
            logger.warn('[update] DMG download failed');
            // Back to available so the user can retry.
            publishState({ status: 'available', version });
          });
        return true;
      }
      // Developer ID: use electron-updater's Squirrel.Mac download.
      logger.info('[update] download started by user', {
        version: currentState.version,
        mode: shouldRunDevUpdate ? 'dev' : 'packaged',
      });
      updateOperationInFlight = true;
      void (
        updateSources
          ? updateSources.downloadUpdate(selectedSource)
          : updater.downloadUpdate()
      )
        .catch(() => {
          logger.warn('[update] download failed');
          publishState({ status: 'error', message: 'download_failed' });
        })
        .finally(() => {
          updateOperationInFlight = false;
        });
      return true;
    }

    if (currentState.status === 'downloaded') {
      logger.info('[update] install requested', {
        version: currentState.version,
        signingMode,
        mode: shouldRunDevUpdate ? 'dev' : 'packaged',
      });
      if (signingMode === 'developer-id') {
        // Developer ID signed: Squirrel.Mac handles replacement and restart.
        clearCachedDownloadVersion();
        updater.quitAndInstall();
      } else {
        // Ad-hoc signed: open DMG in Finder, then quit.
        if (adhocDmgPath) {
          logger.info('[update] opening DMG in Finder', { adhocDmgPath });
          openInFinder(adhocDmgPath);
          schedule(() => quitApp(), 500);
        }
      }
      return true;
    }

    logger.info('[update] install ignored because update is not ready', {
      state: getStateSummary(currentState),
    });
    return false;
  };

  registerGetStateHandler(async () => currentState);
  registerInstallHandler(async () => installUpdate());
  registerGetSourceHandler(() => selectedSource);
  registerSetSourceHandler(source => {
    if (source === 'github' || source === 'oss') {
      selectedSource = source;
      if (!updateSources) {
        if (source === 'oss' && fallbackFeedUrl) {
          updater.setFeedURL({ provider: 'generic', url: fallbackFeedUrl });
        } else if (source === 'github') {
          updater.setFeedURL(GITHUB_UPDATE_FEED);
        }
      }
    }
    return selectedSource;
  });
  registerCheckHandler(async () => {
    void checkForUpdates().catch(() => undefined);
  });

  if (isDev && !shouldRunDevUpdate) {
    logger.info('[update] disabled in dev mode');
    return {
      getState: () => currentState,
      installUpdate,
    };
  }

  if (!isPackaged && !shouldRunDevUpdate) {
    logger.info('[update] disabled because app is not packaged');
    return {
      getState: () => currentState,
      installUpdate,
    };
  }

  updater.autoInstallOnAppQuit = true;

  if (shouldRunDevUpdate) {
    if (devAppVersion?.trim()) {
      setAppVersion(
        devAppVersion.trim(),
        updater as UpdaterVersionOverrideTarget
      );
    }
    updater.forceDevUpdateConfig = true;
    logger.info('[update] dev mode enabled');
  }

  updater.autoDownload = false;

  updater.on('checking-for-update', () => {
    publishState({ status: 'checking' });
    logger.info('[update] checking for updates');
  });

  updater.on('update-available', (info: unknown) => {
    const version =
      typeof info === 'object' && info && 'version' in info
        ? String(info.version)
        : undefined;
    // Store the resolved ZIP URL so ad-hoc mode can derive the DMG URL later.
    const files =
      typeof info === 'object' &&
      info &&
      'files' in info &&
      Array.isArray((info as Record<string, unknown>).files)
        ? ((info as Record<string, unknown>).files as Array<
            Record<string, unknown>
          >)
        : null;
    const architectureFile = files?.find(
      file =>
        typeof file.url === 'string' &&
        file.url.includes(`-mac-${runtimeArch}.zip`)
    );
    const selectedFile = architectureFile ?? files?.[0];
    if (selectedFile && typeof selectedFile.url === 'string') {
      const rawDmgUrl = selectedFile.url.replace(/\.zip$/, '.dmg');
      const feedBase = fallbackFeedUrl ?? updateDownloadUrl;
      if (feedBase) {
        try {
          const normalizedFeedBase = feedBase.endsWith('/')
            ? feedBase
            : `${feedBase}/`;
          availableDmgUrl = new URL(rawDmgUrl, normalizedFeedBase).href;
        } catch {
          availableDmgUrl = rawDmgUrl;
        }
      } else {
        availableDmgUrl = rawDmgUrl;
      }
    }
    // If this version was already downloaded in a previous session, skip to downloaded.
    const cachedVersion = getCachedDownloadVersion();
    if (version && cachedVersion === version) {
      // Verify the cached DMG still exists on disk (system may have cleaned tmp).
      const existingPath = checkDmgExists(version, runtimeArch);
      if (existingPath) {
        adhocDmgPath = existingPath;
        publishState({ status: 'downloaded', version });
        logger.info('[update] update already cached, skipping download', {
          version,
        });
        return;
      }
      // Cache is stale — file was deleted (e.g., macOS cleaned TMPDIR).
      clearCachedDownloadVersion();
      logger.info(
        '[update] cached version file missing, clearing stale cache',
        { version }
      );
      // Fall through to available so the user can re-download.
    }
    // Fallback: DMG may exist on disk from a previous run even if cache is missing.
    if (version) {
      const existingPath = checkDmgExists(version, runtimeArch);
      if (existingPath) {
        adhocDmgPath = existingPath;
        setCachedDownloadVersion(version);
        publishState({ status: 'downloaded', version });
        logger.info('[update] DMG found on disk, skipping download', {
          path: existingPath,
          version,
        });
        return;
      }
    }
    publishState({ status: 'available', version });
    logger.info('[update] update available', { version });
  });

  updater.on('download-progress', (progress: unknown) => {
    const percent =
      typeof progress === 'object' &&
      progress &&
      'percent' in progress &&
      typeof progress.percent === 'number'
        ? Math.max(0, Math.min(100, Math.round(progress.percent)))
        : 0;
    const transferredBytes =
      typeof progress === 'object' &&
      progress &&
      'transferred' in progress &&
      typeof progress.transferred === 'number'
        ? progress.transferred
        : undefined;
    const totalBytes =
      typeof progress === 'object' &&
      progress &&
      'total' in progress &&
      typeof progress.total === 'number'
        ? progress.total
        : undefined;
    publishState({
      status: 'downloading',
      percent,
      transferredBytes,
      totalBytes,
    });
    logger.info('[update] download progress', {
      percent,
      transferredBytes,
      totalBytes,
    });
  });

  updater.on('update-not-available', () => {
    publishState({ status: 'upToDate' });
    logger.info('[update] no update available');
  });

  updater.on('error', (error: unknown) => {
    if (updateOperationInFlight) {
      logger.warn('[update] provider request failed during failover');
      return;
    }
    if (currentState.status === 'downloaded') {
      logger.warn('[update] updater error ignored after download', { error });
      return;
    }
    // In available state, ignore updater noise to keep badge visible for retry.
    if (currentState.status === 'available') {
      logger.warn(
        '[update] updater error ignored (available state kept for retry)',
        {
          error,
        }
      );
      return;
    }
    publishState({
      status: 'error',
      message: error instanceof Error ? error.message : 'update_error',
    });
    logger.warn('[update] updater error', { error });
  });

  updater.on('update-downloaded', (info: unknown) => {
    const version =
      typeof info === 'object' && info && 'version' in info
        ? String(info.version)
        : undefined;
    publishState({ status: 'downloaded', version });
    if (version) {
      setCachedDownloadVersion(version);
    }
    logger.info('[update] update downloaded', { version });
  });

  schedule(() => {
    void checkForUpdates().catch(() => undefined);
  }, checkDelayMs);

  return {
    getState: () => currentState,
    installUpdate,
  };
};
