import { afterEach, describe, expect, it, vi } from 'vitest';

import { AUTHORIZATION_CENTER_IPC_CHANNELS } from 'shared/permissions/authorizationIpc';
import { registerAuthorizationCenterIpc } from '../registerAuthorizationCenterIpc';

type IpcHandler = (event: unknown, input?: unknown) => unknown;

const mocks = vi.hoisted(() => {
  const handlers = new Map<string, IpcHandler>();
  return {
    handlers,
    detect: vi.fn().mockResolvedValue({ resultCode: 'ok' }),
    authorize: vi.fn().mockResolvedValue({ resultCode: 'ok' }),
    reset: vi.fn().mockResolvedValue({ success: true }),
  };
});

vi.mock('electron', () => ({
  ipcMain: {
    handle: vi.fn((channel: string, handler: IpcHandler) => {
      mocks.handlers.set(channel, handler);
    }),
  },
}));

vi.mock('../AuthorizationCenter', () => ({
  AuthorizationCenter: vi.fn().mockImplementation(() => ({
    detect: mocks.detect,
    authorize: mocks.authorize,
    reset: mocks.reset,
  })),
}));

const logger = {
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
} as never;

describe('registerAuthorizationCenterIpc', () => {
  afterEach(() => {
    mocks.handlers.clear();
    mocks.detect.mockClear();
    mocks.authorize.mockClear();
    mocks.reset.mockClear();
  });

  it('拒绝非法权限车道，避免类型擦除后的 IPC 输入进入授权中心', async () => {
    registerAuthorizationCenterIpc({ logger, speechDelegate: null });

    const detectHandler = mocks.handlers.get(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect
    );
    const authorizeHandler = mocks.handlers.get(
      AUTHORIZATION_CENTER_IPC_CHANNELS.authorize
    );
    const resetHandler = mocks.handlers.get(
      AUTHORIZATION_CENTER_IPC_CHANNELS.reset
    );

    await expect(
      detectHandler?.({}, { lane: 'not-a-real-lane' })
    ).rejects.toThrow('Invalid authorization lane');
    await expect(
      authorizeHandler?.({}, { lane: 'not-a-real-lane' })
    ).rejects.toThrow('Invalid authorization lane');
    await expect(
      resetHandler?.({}, 'not-a-real-lane')
    ).rejects.toThrow('Invalid authorization lane');

    expect(mocks.detect).not.toHaveBeenCalled();
    expect(mocks.authorize).not.toHaveBeenCalled();
    expect(mocks.reset).not.toHaveBeenCalled();
  });

  it('保留合法车道输入并交给授权中心执行', async () => {
    registerAuthorizationCenterIpc({ logger, speechDelegate: null });

    const detectHandler = mocks.handlers.get(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect
    );

    await expect(
      detectHandler?.({}, { lane: 'global_mic' })
    ).resolves.toEqual({ resultCode: 'ok' });
    expect(mocks.detect).toHaveBeenCalledWith({ lane: 'global_mic' });
  });
});
