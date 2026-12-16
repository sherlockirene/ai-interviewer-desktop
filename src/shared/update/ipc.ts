// IPC channel names for app update state and install actions.
export const UPDATE_IPC_CHANNELS = {
  getState: 'update:get-state',
  installUpdate: 'update:install',
  stateChanged: 'update:state-changed',
  checkForUpdates: 'update:check',
} as const;
