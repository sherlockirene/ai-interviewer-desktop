// Windows 退出必须等待 STT/Qdrant 回收，避免安装器等待残留进程或端口。
import { afterEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ on: vi.fn(), quit: vi.fn(), send: vi.fn() }));
vi.mock('electron', () => ({
  app: { on: mocks.on, quit: mocks.quit },
  BrowserWindow: { getAllWindows: () => [{ isDestroyed: () => false, webContents: { send: mocks.send } }] },
}));

describe('Windows shutdown cleanup', () => {
  afterEach(() => vi.clearAllMocks());
  it('delays quit until both cleanup operations finish and deduplicates repeated shutdown', async () => {
    const module = await import('../registerWindowsAppCleanup').catch(() => null);
    expect(module?.registerWindowsAppCleanup).toBeTypeOf('function');
    if (!module) return;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const sttCleanup = vi.fn(() => pending);
    const qdrantCleanup = vi.fn().mockResolvedValue(undefined);
    const prepare = module.registerWindowsAppCleanup({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }, sttCleanup, qdrantCleanup });
    const handler = mocks.on.mock.calls.find(call => call[0] === 'before-quit')?.[1];
    expect(handler).toBeTypeOf('function');
    const preventDefault = vi.fn();
    handler({ preventDefault });
    const same = prepare();
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(mocks.quit).not.toHaveBeenCalled();
    release();
    await same;
    await vi.waitFor(() => expect(mocks.quit).toHaveBeenCalledOnce());
    expect(sttCleanup).toHaveBeenCalledOnce();
    expect(qdrantCleanup).toHaveBeenCalledOnce();
    const secondPrevent = vi.fn();
    handler({ preventDefault: secondPrevent });
    expect(secondPrevent).not.toHaveBeenCalled();
  });
  it('continues stopping Qdrant if the renderer is already unavailable', async () => {
    const module = await import('../registerWindowsAppCleanup');
    mocks.send.mockImplementationOnce(() => { throw new Error('fixture'); });
    const qdrantCleanup = vi.fn().mockResolvedValue(undefined);
    const prepare = module.registerWindowsAppCleanup({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }, qdrantCleanup });
    await expect(prepare()).resolves.toBeUndefined();
    expect(qdrantCleanup).toHaveBeenCalledOnce();
  });

});
