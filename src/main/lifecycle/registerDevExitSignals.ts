// 中文：将开发终端的中断信号转为可等待清理的 Electron 正常退出。
import { setWindowsQuitRequested } from './windowsQuitIntent';

interface SignalSource {
  on: (signal: 'SIGINT' | 'SIGTERM', listener: () => void) => unknown;
}

/** 仅由显式开发档案调用；多次信号只请求一次退出。 */
export const registerDevExitSignals = (
  source: SignalSource,
  quit: () => void
): void => {
  let requested = false;
  const requestQuit = () => {
    if (requested) return;
    requested = true;
    setWindowsQuitRequested(true);
    quit();
  };
  source.on('SIGINT', requestQuit);
  source.on('SIGTERM', requestQuit);
};
