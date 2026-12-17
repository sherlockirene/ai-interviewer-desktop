// Preload update API bridge for renderer-facing update state and install action.
import { ipcRenderer } from 'electron';

import { UPDATE_IPC_CHANNELS } from 'shared/update/ipc';
import type { UpdateSource, UpdateState } from 'shared/update/types';

export const createUpdateAPI = () => {
  return {
    getState: (): Promise<UpdateState> =>
      ipcRenderer.invoke(UPDATE_IPC_CHANNELS.getState),
    getSource: (): Promise<UpdateSource> =>
      ipcRenderer.invoke(UPDATE_IPC_CHANNELS.getSource),
    setSource: (source: UpdateSource): Promise<UpdateSource> =>
      ipcRenderer.invoke(UPDATE_IPC_CHANNELS.setSource, source),
    installUpdate: (): Promise<boolean> =>
      ipcRenderer.invoke(UPDATE_IPC_CHANNELS.installUpdate),
    checkForUpdates: (): Promise<void> =>
      ipcRenderer.invoke(UPDATE_IPC_CHANNELS.checkForUpdates),
    onStateChange: (listener: (state: UpdateState) => void) => {
      const handler = (_event: unknown, state: UpdateState) => {
        listener(state);
      };
      ipcRenderer.on(UPDATE_IPC_CHANNELS.stateChanged, handler);
      return () => {
        ipcRenderer.removeListener(UPDATE_IPC_CHANNELS.stateChanged, handler);
      };
    },
  };
};

export type UpdateAPI = ReturnType<typeof createUpdateAPI>;
