// Windows 在退出前等待本地服务回收，避免留下占用端口的 Qdrant/STT 进程。
import { BrowserWindow, app } from 'electron';
import type { Logger } from 'lib/logger/Logger';
import { APP_IPC_CHANNELS } from 'shared/app/ipc';
import { setWindowsQuitRequested } from './windowsQuitIntent';

/** 返回可复用的回收任务，普通退出和更新安装共享同一次回收。 */
export const registerWindowsAppCleanup = (options: {
  logger: Logger;
  sttCleanup?: () => Promise<void> | void;
  qdrantCleanup?: () => Promise<void> | void;
}) => {
  let cleanup: Promise<void> | undefined;
  let finished = false;
  let quitPending = false;
  const prepare = (): Promise<void> => {
    if (cleanup) return cleanup;
    for (const window of BrowserWindow.getAllWindows()) {
      try {
        if (!window.isDestroyed())
          window.webContents.send(APP_IPC_CHANNELS.shutdown);
      } catch {
        options.logger.warn('[app] shutdown notification failed');
      }
    }
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('windows_cleanup_timeout')),
        15000
      );
    });
    cleanup = Promise.race([
      Promise.all([
        Promise.resolve().then(() => options.sttCleanup?.()),
        Promise.resolve().then(() => options.qdrantCleanup?.()),
      ]).then(() => undefined),
      timeout,
    ])
      .catch(error => {
        cleanup = undefined;
        throw error;
      })
      .finally(() => clearTimeout(timer));
    return cleanup;
  };
  app.on('before-quit', event => {
    if (finished) return;
    event.preventDefault();
    if (quitPending) return;
    quitPending = true;
    void prepare()
      .then(() => {
        finished = true;
        setWindowsQuitRequested(true);
        app.quit();
      })
      .catch(() => {
        quitPending = false;
        setWindowsQuitRequested(false);
        options.logger.warn('[app] Windows shutdown cleanup failed');
      });
  });
  return prepare;
};
