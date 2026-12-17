// Unit tests for preload update API bridge.
import { describe, expect, it, vi } from 'vitest';

import { UPDATE_IPC_CHANNELS } from 'shared/update/ipc';
import type { UpdateState } from 'shared/update/types';
import { createUpdateAPI } from '../updateAPI';

const invokeMock = vi.fn();
const onMock = vi.fn();
const removeListenerMock = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
    on: (...args: unknown[]) => onMock(...args),
    removeListener: (...args: unknown[]) => removeListenerMock(...args),
  },
}));

describe('createUpdateAPI', () => {
  it('forwards get/install calls over IPC and subscribes to state updates', async () => {
    const state: UpdateState = { status: 'downloaded', version: '0.1.1' };
    invokeMock.mockResolvedValueOnce(state);
    invokeMock.mockResolvedValueOnce(true);
    const listener = vi.fn();
    const api = createUpdateAPI();

    const result = await api.getState();
    const unsubscribe = api.onStateChange(listener);
    const handler = onMock.mock.calls[0]?.[1] as
      | ((event: unknown, nextState: UpdateState) => void)
      | undefined;
    handler?.({}, state);
    const installResult = await api.installUpdate();
    unsubscribe();

    expect(result).toEqual(state);
    expect(listener).toHaveBeenCalledWith(state);
    expect(installResult).toBe(true);
    expect(invokeMock).toHaveBeenCalledWith(UPDATE_IPC_CHANNELS.getState);
    expect(invokeMock).toHaveBeenCalledWith(UPDATE_IPC_CHANNELS.installUpdate);
    expect(removeListenerMock).toHaveBeenCalledWith(
      UPDATE_IPC_CHANNELS.stateChanged,
      handler
    );
  });

  it('exposes checkForUpdates over IPC for error retry', async () => {
    invokeMock.mockResolvedValueOnce(undefined);
    const api = createUpdateAPI();

    await api.checkForUpdates();

    expect(invokeMock).toHaveBeenCalledWith(UPDATE_IPC_CHANNELS.checkForUpdates);
  });

  it('reads and changes the selected update source over IPC', async () => {
    invokeMock.mockClear();
    invokeMock.mockResolvedValueOnce('oss').mockResolvedValueOnce('github');
    const api = createUpdateAPI();

    await expect(api.getSource()).resolves.toBe('oss');
    await expect(api.setSource('github')).resolves.toBe('github');

    expect(invokeMock).toHaveBeenNthCalledWith(1, UPDATE_IPC_CHANNELS.getSource);
    expect(invokeMock).toHaveBeenNthCalledWith(
      2,
      UPDATE_IPC_CHANNELS.setSource,
      'github'
    );
  });
});
