// NSIS 安装前已经确认退出并回收资源，不应再次被主窗口的退出弹窗阻断。
import { afterEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ create: vi.fn(), dialog: vi.fn().mockResolvedValue({ response: 0 }), quit: vi.fn(), exit: vi.fn() }));
vi.mock('lib/electron-app/factories/windows/create', () => ({ createWindow: mocks.create }));
vi.mock('electron-context-menu', () => ({ default: vi.fn() }));
vi.mock('electron', () => ({
  app: { getAppPath: () => '/app', getPath: () => '/not-a-settings-directory', getLocale: () => 'en', exit: mocks.exit, quit: mocks.quit },
  dialog: { showMessageBox: mocks.dialog },
  ipcMain: { handle: vi.fn() },
  screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1920, height: 1080 } }) },
}));
vi.mock('shared/constants', () => ({ ENVIRONMENT: { IS_DEV: false } }));
import { MainWindow } from '../main';
import { setUpdateQuitRequested } from '../../update/updateQuitIntent';
import { setWindowsQuitRequested } from '../../lifecycle/windowsQuitIntent';

describe('Windows update exit', () => {
  afterEach(() => { setUpdateQuitRequested(false); setWindowsQuitRequested(false); vi.clearAllMocks(); });
  const closeWindow = async (updating: boolean) => {
    const events = new Map<string, (...args: unknown[]) => unknown>();
    mocks.create.mockReturnValue({
      webContents: { on: vi.fn(), send: vi.fn() },
      on: (event: string, listener: (...args: unknown[]) => unknown) => { events.set(event, listener); },
      getSize: () => [1200, 800], isMaximized: () => false, setShape: vi.fn(),
    });
    await MainWindow('win32');
    setUpdateQuitRequested(updating);
    const event = { preventDefault: vi.fn() };
    await events.get('close')?.(event);
    return event;
  };

  it('uses graceful app.quit after a confirmed macOS window close', async () => {
    const events = new Map<string, (...args: unknown[]) => unknown>();
    mocks.create.mockReturnValue({ webContents: { on: vi.fn(), send: vi.fn() },
      on: (event: string, listener: (...args: unknown[]) => unknown) => { events.set(event, listener); },
      getSize: () => [1200, 800], isMaximized: () => false, setShape: vi.fn() });
    mocks.dialog.mockResolvedValueOnce({ response: 1, checkboxChecked: false });
    await MainWindow('darwin');
    await events.get('close')?.({ preventDefault: vi.fn() });
    expect(mocks.quit).toHaveBeenCalledOnce();
    expect(mocks.exit).not.toHaveBeenCalled();
    const again = { preventDefault: vi.fn() };
    await events.get('close')?.(again);
    expect(again.preventDefault).not.toHaveBeenCalled();
  });

  it('allows an explicitly requested update to close the window without a second confirmation', async () => {
    expect((await closeWindow(true)).preventDefault).not.toHaveBeenCalled();
    expect(mocks.dialog).not.toHaveBeenCalled();
  });
  it('retains the normal close confirmation', async () => {
    expect((await closeWindow(false)).preventDefault).toHaveBeenCalledOnce();
    expect(mocks.dialog).toHaveBeenCalledOnce();
  });
});
