// Tests that quitting waits for the owned services and does not run cleanup twice.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerAppCleanup } from '../registerAppCleanup';

const mocks = vi.hoisted(() => ({ on: vi.fn(), quit: vi.fn(), send: vi.fn() }));
vi.mock('electron', () => ({
  app: { on: mocks.on, quit: mocks.quit },
  BrowserWindow: { getAllWindows: () => [{ isDestroyed: () => false, webContents: { send: mocks.send } }] },
}));

describe.skipIf(process.platform === 'win32')('registerAppCleanup', () => {
  afterEach(() => vi.clearAllMocks());
  it('waits for Qdrant and STT before completing quit, even on repeated requests', async () => {
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const qdrantCleanup = vi.fn(() => pending);
    const sttCleanup = vi.fn().mockResolvedValue(undefined);
    registerAppCleanup({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }, sttCleanup, qdrantCleanup });
    const handler = mocks.on.mock.calls.find(call => call[0] === 'will-quit')?.[1];
    expect(handler).toBeTypeOf('function');
    const preventDefault = vi.fn();
    handler({ preventDefault });
    handler({ preventDefault });
    await Promise.resolve();
    expect(preventDefault).toHaveBeenCalledTimes(2);
    expect(qdrantCleanup).toHaveBeenCalledOnce();
    expect(mocks.quit).not.toHaveBeenCalled();
    release();
    await vi.waitFor(() => expect(mocks.quit).toHaveBeenCalledOnce());
    const last = vi.fn();
    handler({ preventDefault: last });
    expect(last).not.toHaveBeenCalled();
  });
  it('still waits for Qdrant if another cleanup rejects', async () => {
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const qdrantCleanup = vi.fn(() => pending);
    registerAppCleanup({ logger, sttCleanup: async () => { throw new Error('fixture'); }, qdrantCleanup });
    const handler = mocks.on.mock.calls.find(call => call[0] === 'will-quit')?.[1];
    handler({ preventDefault: vi.fn() });
    await vi.waitFor(() => expect(qdrantCleanup).toHaveBeenCalledOnce());
    expect(mocks.quit).not.toHaveBeenCalled();
    release();
    await vi.waitFor(() => expect(mocks.quit).toHaveBeenCalledOnce());
    expect(logger.warn).toHaveBeenCalled();
  });

  it('still stops Qdrant if a window cannot receive the shutdown message', async () => {
    mocks.send.mockImplementationOnce(() => { throw new Error('window closed'); });
    const qdrantCleanup = vi.fn().mockResolvedValue(undefined);
    registerAppCleanup({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }, qdrantCleanup });
    const handler = mocks.on.mock.calls.find(call => call[0] === 'will-quit')?.[1];
    expect(() => handler({ preventDefault: vi.fn() })).not.toThrow();
    await vi.waitFor(() => expect(qdrantCleanup).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(mocks.quit).toHaveBeenCalledOnce());
  });

});
