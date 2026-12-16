// 中文：主页和设置页共用当前平台及自定义快捷键的状态栏提示。
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAcceleratorForDisplay } from 'renderer/shared/utils/formatAccelerator';
import { useShortcutCacheStore } from 'renderer/store/shortcut/shortcutCacheStore';

/** 中文：优先显示悬浮窗操作，快捷键配置变化时同步更新。 */
export function useStatusShortcutHints(): string[] {
  const { t } = useTranslation('settings');
  const config = useShortcutCacheStore(state => state.config);
  const platform = window.App?.runtime?.platform ?? 'darwin';
  return useMemo(() => {
    if (!config) return [];
    const bindings = [...config.bindings]
      .filter(binding => binding.enabled)
      .sort((a, b) => {
        if (a.actionId === 'window.toggleVisibility') return -1;
        if (b.actionId === 'window.toggleVisibility') return 1;
        return 0;
      });
    return bindings.map(binding => {
      const label = t(`shortcuts.actions.${binding.actionId}.label`);
      const resolved =
        label === `shortcuts.actions.${binding.actionId}.label`
          ? binding.actionId
          : label;
      const parts = formatAcceleratorForDisplay(binding.accelerator, platform);
      return `${platform === 'darwin' ? parts.join('') : parts.join('+')}: ${resolved}`;
    });
  }, [config, t, platform]);
}
