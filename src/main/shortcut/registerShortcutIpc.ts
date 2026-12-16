import { ipcMain } from 'electron';
import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';
import type { ShortcutBinding, ShortcutConfig } from 'shared/shortcut/types';
import { createAppLogger } from 'lib/logger';
import type { ShortcutManager } from './ShortcutManager';

const logger = createAppLogger('main');

export function registerShortcutIpc(manager: ShortcutManager): void {
  // Queries
  ipcMain.handle(SHORTCUT_IPC_CHANNELS.getConfig, () => {
    try {
      return manager.getConfig();
    } catch (err) {
      logger.error('getConfig failed');
      return manager.getDefaults();
    }
  });

  ipcMain.handle(SHORTCUT_IPC_CHANNELS.getDefaults, () => manager.getDefaults());

  ipcMain.handle(SHORTCUT_IPC_CHANNELS.getAllActions, () => manager.getAllActions());

  ipcMain.handle(
    SHORTCUT_IPC_CHANNELS.validateBinding,
    (_event, binding: ShortcutBinding) => {
      const conflicts = manager.validateBinding(binding);
      return { valid: !conflicts.some((c) => c.level === 'error'), conflicts };
    },
  );

  // Commands
  ipcMain.handle(
    SHORTCUT_IPC_CHANNELS.updateBinding,
    async (_event, binding: ShortcutBinding) => {
      const config = manager.getConfig();
      if (!config) return { saved: false, conflicts: [], config: manager.getDefaults() };

      const existingIndex = config.bindings.findIndex((b) => b.id === binding.id);
      if (existingIndex >= 0) {
        config.bindings[existingIndex] = binding;
      } else {
        config.bindings.push(binding);
      }
      const result = await manager.handleConfigUpdate(config);
      return result;
    },
  );

  ipcMain.handle(
    SHORTCUT_IPC_CHANNELS.removeBinding,
    async (_event, { bindingId }: { bindingId: string }) => {
      const config = manager.getConfig();
      if (!config) return { config: manager.getDefaults() };

      const binding = config.bindings.find((b) => b.id === bindingId);
      if (binding) binding.enabled = false;
      await manager.handleConfigUpdate(config);
      return { config };
    },
  );

  ipcMain.handle(
    SHORTCUT_IPC_CHANNELS.resetDefaults,
    async (_event, { actionId }: { actionId?: string }) => {
      const defaults = manager.getDefaults();
      if (actionId) {
        const currentConfig = manager.getConfig();
        if (!currentConfig) {
          await manager.handleConfigUpdate(defaults);
          return defaults;
        }
        const defaultBindings = defaults.bindings.filter(
          (b) => b.actionId === actionId,
        );
        const otherBindings = currentConfig.bindings.filter(
          (b) => b.actionId !== actionId,
        );
        const newConfig: ShortcutConfig = {
          ...currentConfig,
          bindings: [...otherBindings, ...defaultBindings],
          lastModified: Date.now(),
        };
        await manager.handleConfigUpdate(newConfig);
        return newConfig;
      }
      await manager.handleConfigUpdate(defaults);
      return defaults;
    },
  );

  ipcMain.handle(
    SHORTCUT_IPC_CHANNELS.setContext,
    (_event, partial: Record<string, unknown>) => {
      manager.handleContextUpdate(partial as any);
    },
  );

  // E2E test-only: trigger an action by ID
  if (process.env.E2E_TEST === 'true') {
    ipcMain.handle('shortcut:test-trigger-action', (_event, actionId: string) => {
      return manager.triggerAction(actionId);
    });
  }
}
