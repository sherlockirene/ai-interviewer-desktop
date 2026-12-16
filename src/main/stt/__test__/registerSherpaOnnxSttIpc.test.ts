import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STT_IPC_CHANNELS } from 'shared/stt/ipc';
import { registerSherpaOnnxSttIpc } from '../registerSherpaOnnxSttIpc';

const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
}));

vi.mock('electron', () => ({
  ipcMain: { handle: mocks.handle },
}));

describe('registerSherpaOnnxSttIpc', () => {
  beforeEach(() => {
    mocks.handle.mockReset();
  });

  it('把本地模型会话的启动、音频、结束和关闭绑定到公共 IPC', async () => {
    const service = {
      /** 中文：测试本地模型启动调用。 */
      start: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试本地模型音频调用。 */
      sendAudio: vi.fn().mockResolvedValue([
        { phase: 'partial' as const, text: 'partial' },
      ]),
      /** 中文：测试本地模型完成调用。 */
      finish: vi.fn().mockResolvedValue([
        { phase: 'final' as const, text: 'final' },
      ]),
      /** 中文：测试本地模型取消调用。 */
      close: vi.fn().mockResolvedValue(undefined),
      /** 中文：测试应用退出时的清理调用。 */
      shutdown: vi.fn().mockResolvedValue(undefined),
    };

    const registration = registerSherpaOnnxSttIpc({ service });
    const findHandler = (channel: string) =>
      mocks.handle.mock.calls.find(call => call[0] === channel)?.[1] as
        | ((event: unknown, payload?: unknown) => unknown)
        | undefined;
    const startHandler = findHandler(STT_IPC_CHANNELS.sherpaOnnxStart);
    const sendHandler = findHandler(STT_IPC_CHANNELS.sherpaOnnxSendAudio);
    const finishHandler = findHandler(STT_IPC_CHANNELS.sherpaOnnxFinish);
    const closeHandler = findHandler(STT_IPC_CHANNELS.sherpaOnnxClose);

    await startHandler?.({}, {
      sessionId: 'local-session-1',
      sampleRate: 16_000,
    });
    await expect(
      sendHandler?.({}, {
        sessionId: 'local-session-1',
        sampleRate: 16_000,
        samples: new Float32Array([0.1]),
      })
    ).resolves.toEqual([{ phase: 'partial', text: 'partial' }]);
    await expect(finishHandler?.({}, 'local-session-1')).resolves.toEqual([
      { phase: 'final', text: 'final' },
    ]);
    await closeHandler?.({}, 'local-session-1');
    await registration.shutdown();

    expect(service.start).toHaveBeenCalledWith({
      sessionId: 'local-session-1',
      sampleRate: 16_000,
    });
    expect(service.sendAudio).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'local-session-1' })
    );
    expect(service.finish).toHaveBeenCalledWith('local-session-1');
    expect(service.close).toHaveBeenCalledWith('local-session-1');
    expect(service.shutdown).toHaveBeenCalledTimes(1);
  });
});
