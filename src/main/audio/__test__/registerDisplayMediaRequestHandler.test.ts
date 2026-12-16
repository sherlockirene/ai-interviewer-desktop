import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  setDisplayMediaRequestHandler: vi.fn(),
  getSources: vi.fn(),
}));

vi.mock('electron', () => ({
  session: {
    defaultSession: {
      setDisplayMediaRequestHandler: mocks.setDisplayMediaRequestHandler,
    },
  },
  desktopCapturer: { getSources: mocks.getSources },
}));

import { registerDisplayMediaRequestHandler } from '../registerDisplayMediaRequestHandler';

describe('registerDisplayMediaRequestHandler', () => {
  beforeEach(() => {
    mocks.setDisplayMediaRequestHandler.mockReset();
    mocks.getSources.mockReset();
  });

  it('在主进程为 getDisplayMedia 提供屏幕来源和 loopback 音频', async () => {
    const source = {
      /** 中文：主进程桌面捕获源，交给 Electron 的显示媒体回调。 */
      id: 'screen:primary',
    };
    mocks.getSources.mockResolvedValue([source]);

    registerDisplayMediaRequestHandler();
    const handler = mocks.setDisplayMediaRequestHandler.mock.calls[0]?.[0];
    const callback = vi.fn();

    expect(handler).toBeTypeOf('function');
    handler({}, callback);
    await vi.waitFor(() => {
      expect(callback).toHaveBeenCalledWith({
        /** 中文：显示媒体请求需要的屏幕来源。 */
        video: source,
        /** 中文：Electron 负责回送桌面系统音频。 */
        audio: 'loopback',
      });
    });
    expect(mocks.getSources).toHaveBeenCalledWith({
      types: ['screen'],
      thumbnailSize: { width: 1, height: 1 },
    });
  });

  it('没有桌面来源时拒绝本次显示媒体请求而不抛出未处理异常', async () => {
    mocks.getSources.mockResolvedValue([]);

    registerDisplayMediaRequestHandler();
    const handler = mocks.setDisplayMediaRequestHandler.mock.calls[0]?.[0];
    const callback = vi.fn();

    handler({}, callback);
    await vi.waitFor(() => {
      expect(callback).toHaveBeenCalledWith({});
    });
  });
});
