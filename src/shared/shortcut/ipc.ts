// IPC channel names for shortcut management.

export const SHORTCUT_IPC_CHANNELS = {
  // Query
  getConfig: 'shortcut:get-config',
  getDefaults: 'shortcut:get-defaults',
  getAllActions: 'shortcut:get-all-actions',
  validateBinding: 'shortcut:validate-binding',

  // Command
  updateBinding: 'shortcut:update-binding',
  removeBinding: 'shortcut:remove-binding',
  resetDefaults: 'shortcut:reset-defaults',
  setContext: 'shortcut:set-context',

  // Event
  configChanged: 'shortcut:config-changed',
  actionTriggered: 'shortcut:action-triggered',
  registerFailed: 'shortcut:register-failed',
  visibilityChanged: 'window:visibility-changed',
} as const;
