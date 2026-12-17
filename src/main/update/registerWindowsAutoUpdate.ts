// Windows 专用 NSIS 更新流程；共享 UI/IPC 协议，不使用 macOS DMG 或缓存逻辑。
import { BrowserWindow, app, ipcMain } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { Logger } from 'lib/logger/Logger';
import { UPDATE_IPC_CHANNELS } from 'shared/update/ipc';
import type { UpdateSource, UpdateState } from 'shared/update/types';
import { setUpdateQuitRequested } from './updateQuitIntent';
import {
  GITHUB_UPDATE_FEED,
  createUpdateSourceFailover,
} from './updateSourceFailover';

type WindowsUpdaterEvent =
  | 'checking-for-update'
  | 'update-available'
  | 'download-progress'
  | 'update-downloaded'
  | 'update-not-available'
  | 'error';

interface WindowsUpdater {
  autoDownload: boolean;
  autoInstallOnAppQuit?: boolean;
  setFeedURL: (
    options: import('./updateSourceFailover').UpdateFeedOptions
  ) => void;
  checkForUpdates: () => Promise<unknown>;
  downloadUpdate: () => Promise<unknown>;
  quitAndInstall: (silent?: boolean, restart?: boolean) => void;
  on: (
    event: WindowsUpdaterEvent,
    handler: (...args: unknown[]) => void
  ) => unknown;
}

export interface WindowsAutoUpdateOptions {
  logger: Logger;
  updater?: WindowsUpdater;
  isEnabled?: boolean;
  getVersion?: () => string;
  beforeInstall?: () => Promise<void>;
  broadcast?: (state: UpdateState) => void;
  handle?: (channel: string, callback: (...args: unknown[]) => unknown) => void;
  schedule?: (callback: () => void, delay: number) => void;
  fallbackFeedUrl?: string;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

/** 仅显式点击才下载/安装；安装前等待业务资源回收，失败可重试。 */
export const registerWindowsAutoUpdate = ({
  logger,
  updater = autoUpdater,
  isEnabled = app.isPackaged && process.env.NODE_ENV !== 'development',
  getVersion = () => app.getVersion(),
  beforeInstall = async () => undefined,
  broadcast = state => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed())
        window.webContents.send(UPDATE_IPC_CHANNELS.stateChanged, state);
    }
  },
  handle = (channel, callback) => {
    ipcMain.handle(channel, (_event, ...args) => callback(...args));
  },
  schedule = (callback, delay) => {
    setTimeout(callback, delay);
  },
  fallbackFeedUrl = process.env.ELECTRON_UPDATE_BASE_URL?.trim(),
}: WindowsAutoUpdateOptions) => {
  const updateSources =
    process.env.ELECTRON_UPDATE_PROVIDER === 'generic' || !fallbackFeedUrl
      ? null
      : createUpdateSourceFailover({ updater, fallbackFeedUrl });
  let selectedSource: UpdateSource =
    process.env.ELECTRON_UPDATE_PROVIDER === 'generic' ? 'oss' : 'github';
  let state: UpdateState = { status: 'idle', currentVersion: getVersion() };
  let targetVersion: string | undefined;
  let checkInFlight: Promise<void> | undefined;
  let downloadInFlight = false;
  let installing = false;
  const isDownloaded = () => state.status === 'downloaded';
  const publish = (next: UpdateState) => {
    state = { ...next, currentVersion: getVersion() };
    broadcast(state);
    logger.info('[update] Windows state changed', { status: state.status });
  };
  const check = async (): Promise<void> => {
    if (
      !isEnabled ||
      state.status === 'downloaded' ||
      state.status === 'downloading'
    )
      return;
    if (selectedSource === 'oss' && !fallbackFeedUrl) {
      publish({ status: 'error', message: 'update_oss_source_unavailable' });
      return;
    }
    if (checkInFlight) return checkInFlight;
    publish({ status: 'checking' });
    const operation = Promise.resolve()
      .then(() =>
        updateSources
          ? updateSources.checkForUpdates(selectedSource)
          : updater.checkForUpdates()
      )
      .then(() => undefined)
      .catch(() => {
        if (state.status !== 'downloaded')
          publish({ status: 'error', message: 'update_check_failed' });
      })
      .then(() => {
        if (updateSources && updateSources.activeSource !== selectedSource) {
          logger.warn(
            '[update] selected update source unavailable; backup feed used'
          );
        }
      });
    checkInFlight = operation;
    try {
      await operation;
    } finally {
      if (checkInFlight === operation) checkInFlight = undefined;
    }
  };
  const installUpdate = async (): Promise<boolean> => {
    if (!isEnabled || installing) return false;
    if (state.status === 'available') {
      publish({ status: 'downloading', percent: 0, version: targetVersion });
      downloadInFlight = true;
      try {
        await (updateSources
          ? updateSources.downloadUpdate(selectedSource)
          : updater.downloadUpdate());
        if (updateSources && updateSources.activeSource !== selectedSource) {
          logger.warn(
            '[update] selected update source unavailable; backup package used'
          );
        }
      } catch {
        if (!isDownloaded())
          publish({ status: 'error', message: 'update_download_failed' });
      } finally {
        downloadInFlight = false;
      }
      return true;
    }
    if (state.status !== 'downloaded') return false;
    installing = true;
    try {
      await beforeInstall();
      setUpdateQuitRequested(true);
      updater.quitAndInstall(false, true);
      return true;
    } catch {
      installing = false;
      setUpdateQuitRequested(false);
      logger.warn('[update] Windows install preparation failed');
      return false;
    }
  };

  handle(UPDATE_IPC_CHANNELS.getState, () => state);
  handle(UPDATE_IPC_CHANNELS.getSource, () => selectedSource);
  handle(UPDATE_IPC_CHANNELS.setSource, source => {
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
  handle(UPDATE_IPC_CHANNELS.checkForUpdates, check);
  handle(UPDATE_IPC_CHANNELS.installUpdate, installUpdate);
  if (isEnabled) {
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;
    updater.on('checking-for-update', () => {
      if (state.status !== 'downloaded' && state.status !== 'downloading')
        publish({ status: 'checking' });
    });
    updater.on('update-available', value => {
      if (state.status === 'downloaded' || state.status === 'downloading')
        return;
      const version = asRecord(value).version;
      targetVersion = typeof version === 'string' ? version : undefined;
      publish({ status: 'available', version: targetVersion });
    });
    updater.on('download-progress', value => {
      if (state.status === 'downloaded') return;
      const progress = asRecord(value);
      const number = (key: string) =>
        typeof progress[key] === 'number' && Number.isFinite(progress[key])
          ? Math.max(0, progress[key] as number)
          : undefined;
      publish({
        status: 'downloading',
        version: targetVersion,
        percent: Math.min(100, Math.round(number('percent') ?? 0)),
        transferredBytes: number('transferred'),
        totalBytes: number('total'),
      });
    });
    updater.on('update-downloaded', value => {
      const version = asRecord(value).version;
      if (typeof version === 'string') targetVersion = version;
      publish({ status: 'downloaded', version: targetVersion });
    });
    updater.on('update-not-available', () => {
      if (state.status !== 'downloaded' && state.status !== 'downloading')
        publish({ status: 'upToDate' });
    });
    updater.on('error', () => {
      if (checkInFlight || downloadInFlight) return;
      if (state.status === 'downloaded') {
        if (installing) {
          installing = false;
          setUpdateQuitRequested(false);
        }
        return;
      }
      publish({ status: 'error', message: 'update_failed' });
    });
    schedule(() => {
      void check();
    }, 3000);
  }
  return { getState: () => state, installUpdate };
};
