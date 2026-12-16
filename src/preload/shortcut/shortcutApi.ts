import { ipcRenderer } from 'electron';
import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';
import type { ShortcutAction, ShortcutBinding, ShortcutConfig, ShortcutConflict } from 'shared/shortcut/types';

export const createShortcutAPI = () => ({
  getConfig: (): Promise<ShortcutConfig> => ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.getConfig),
  getAllActions: (): Promise<ShortcutAction[]> => ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.getAllActions),
  getDefaults: (): Promise<ShortcutConfig> => ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.getDefaults),
  validateBinding: (binding: ShortcutBinding): Promise<{ valid: boolean; conflicts: ShortcutConflict[] }> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.validateBinding, binding),
  updateBinding: (binding: ShortcutBinding): Promise<{ saved: boolean; conflicts: ShortcutConflict[]; config?: ShortcutConfig }> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.updateBinding, binding),
  removeBinding: (bindingId: string): Promise<{ config: ShortcutConfig }> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.removeBinding, { bindingId }),
  resetDefaults: (actionId?: string): Promise<ShortcutConfig> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.resetDefaults, { actionId }),
  setContext: (partial: Record<string, unknown>): Promise<void> =>
    ipcRenderer.invoke(SHORTCUT_IPC_CHANNELS.setContext, partial),
  onConfigChanged: (callback: (config: ShortcutConfig) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, config: ShortcutConfig) => callback(config);
    ipcRenderer.on(SHORTCUT_IPC_CHANNELS.configChanged, handler);
    return () => { ipcRenderer.removeListener(SHORTCUT_IPC_CHANNELS.configChanged, handler); };
  },
  onActionTriggered: (callback: (data: { actionId: string; bindingId: string }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { actionId: string; bindingId: string }) => callback(data);
    ipcRenderer.on(SHORTCUT_IPC_CHANNELS.actionTriggered, handler);
    return () => { ipcRenderer.removeListener(SHORTCUT_IPC_CHANNELS.actionTriggered, handler); };
  },
  onRegisterFailed: (callback: (data: { bindingId: string; accelerator: string }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { bindingId: string; accelerator: string }) => callback(data);
    ipcRenderer.on(SHORTCUT_IPC_CHANNELS.registerFailed, handler);
    return () => { ipcRenderer.removeListener(SHORTCUT_IPC_CHANNELS.registerFailed, handler); };
  },
  onVisibilityChanged: (callback: (data: { visible: boolean }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { visible: boolean }) => callback(data);
    ipcRenderer.on(SHORTCUT_IPC_CHANNELS.visibilityChanged, handler);
    return () => { ipcRenderer.removeListener(SHORTCUT_IPC_CHANNELS.visibilityChanged, handler); };
  },
  // E2E test-only: trigger an action by ID
  testTriggerAction: (actionId: string): Promise<boolean> =>
    ipcRenderer.invoke('shortcut:test-trigger-action', actionId),
});

export type ShortcutAPI = ReturnType<typeof createShortcutAPI>;
