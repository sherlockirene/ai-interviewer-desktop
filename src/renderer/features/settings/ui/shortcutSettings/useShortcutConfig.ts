import { useCallback, useEffect, useState } from 'react';
import { useShortcutCacheStore } from 'renderer/store/shortcut/shortcutCacheStore';
import type { ShortcutBinding, ShortcutConfig } from 'shared/shortcut/types';

export function useShortcutConfig() {
  /** 中文：页面级保存失败提示，不覆盖主进程的既有绑定缓存。 */
  const [saveError, setSaveError] = useState(false);
  const { config, actions, isLoading, setConfig, setActions, setIsLoading } =
    useShortcutCacheStore();

  const loadConfig = useCallback(async () => {
    setIsLoading(true);
    try {
      const [cfg, acts] = await Promise.all([
        window.App.shortcut.getConfig(),
        window.App.shortcut.getAllActions(),
      ]);
      setConfig(cfg);
      setActions(acts);
    } catch {
      const defaults = await window.App.shortcut.getDefaults();
      setConfig(defaults);
      try {
        const acts = await window.App.shortcut.getAllActions();
        setActions(acts);
      } catch {
        // actions will remain empty
      }
    }
  }, [setConfig, setActions, setIsLoading]);

  useEffect(() => {
    loadConfig();
    const unsubscribe = window.App.shortcut.onConfigChanged((cfg: ShortcutConfig) => {
      setConfig(cfg);
    });
    return unsubscribe;
  }, [loadConfig, setConfig]);

  const updateBinding = useCallback(
    async (binding: ShortcutBinding) => {
      setSaveError(false);
      try {
        const result = await window.App.shortcut.updateBinding(binding);
        if (result.saved && result.config) setConfig(result.config);
        return result;
      } catch {
        return {
          saved: false,
          conflicts: [
            {
              level: 'error' as const,
              source: 'validation' as const,
              code: 'saveFailed' as const,
              message: 'Shortcut save failed',
              affectedBindings: [binding.id],
            },
          ],
        };
      }
    },
    [setConfig]
  );

  const removeBinding = useCallback(
    async (bindingId: string) => {
      setSaveError(false);
      try {
        const result = await window.App.shortcut.removeBinding(bindingId);
        setConfig(result.config);
      } catch {
        setSaveError(true);
      }
    },
    [setConfig]
  );

  const resetDefaults = useCallback(
    async (actionId?: string) => {
      setSaveError(false);
      try {
        const cfg = await window.App.shortcut.resetDefaults(actionId);
        setConfig(cfg);
      } catch {
        setSaveError(true);
      }
    },
    [setConfig]
  );

  return {
    config,
    actions,
    isLoading,
    saveError,
    loadConfig,
    updateBinding,
    removeBinding,
    resetDefaults,
  };
}
