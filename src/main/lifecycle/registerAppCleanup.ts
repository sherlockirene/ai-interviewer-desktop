// Main-process shutdown handler to release system resources.
import { app, BrowserWindow } from 'electron';

import { APP_IPC_CHANNELS } from 'shared/app/ipc';
import type { Logger } from 'lib/logger/Logger';
import { registerWindowsAppCleanup } from './registerWindowsAppCleanup';

type CleanupDeps = {
  logger: Logger;
  sttCleanup?: () => Promise<void> | void;
  qdrantCleanup?: () => Promise<void> | void;
};

export const registerAppCleanup = ({
  logger,
  sttCleanup,
  qdrantCleanup,
}: CleanupDeps) => {
  if (process.platform === 'win32') {
    return registerWindowsAppCleanup({ logger, sttCleanup, qdrantCleanup });
  }
  let finished = false;
  let pending = false;
  app.on('will-quit', event => {
    if (finished) return;
    event.preventDefault();
    if (pending) return;
    pending = true;
    logger.info('[app] shutdown cleanup');
    for (const window of BrowserWindow.getAllWindows()) {
      try {
        if (!window.isDestroyed()) window.webContents.send(APP_IPC_CHANNELS.shutdown);
      } catch {
        logger.warn('[app] shutdown notification failed');
      }
    }
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<void>(resolve => {
      timer = setTimeout(() => {
        logger.warn('[app] shutdown cleanup timed out');
        resolve();
      }, 15000);
    });
    const cleanup = Promise.allSettled([
      Promise.resolve().then(() => sttCleanup?.()),
      Promise.resolve().then(() => qdrantCleanup?.()),
    ]).then(results => {
      if (results.some(result => result.status === 'rejected')) {
        logger.warn('[app] shutdown cleanup failed');
      }
    });
    void Promise.race([cleanup, timeout]).finally(() => {
      clearTimeout(timer);
      finished = true;
      app.quit();
    });
  });
};
