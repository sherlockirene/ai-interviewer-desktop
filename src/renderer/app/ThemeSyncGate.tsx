// 应用唯一外观同步入口；不执行业务请求，也不重挂载子树。
import { type ReactNode, useLayoutEffect } from 'react';
import { toInterfaceFontStack } from '../shared/ui/theme/interfaceTypography';
import { resolveThemePreferences } from '../shared/ui/theme/themePreferences';
import { useSettingsStore } from '../store/settings/useSettingsStore';

/** 同步应用外观，不持有业务状态。 */
export interface ThemeSyncGateProps {
  /** 保持节点身份的业务内容。 */
  children: ReactNode;
}

export function ThemeSyncGate({ children }: ThemeSyncGateProps) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const attributes = [
      'data-ui-theme',
      'data-theme-mode',
      'data-theme-accent',
      'data-ui-font-scale',
    ];
    const previous = attributes.map(name => root.getAttribute(name));
    const wasDark = root.classList.contains('dark');
    const colorScheme = root.style.colorScheme;
    const fontStack = root.style.getPropertyValue('--font-sans');
    const fontStackPriority = root.style.getPropertyPriority('--font-sans');
    const fontScale = root.style.getPropertyValue('--ui-font-scale');
    const fontScalePriority = root.style.getPropertyPriority('--ui-font-scale');
    const media =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const apply = () => {
      const theme = resolveThemePreferences(
        useSettingsStore.getState().themePreferences,
        media?.matches ?? false
      );
      root.setAttribute('data-ui-theme', '');
      root.dataset.themeMode = theme.mode;
      root.dataset.themeAccent = theme.accent;
      root.classList.toggle('dark', theme.mode === 'dark');
      root.style.colorScheme = theme.mode;
      const uiFontScale = useSettingsStore.getState().uiFontScale;
      root.dataset.uiFontScale = String(uiFontScale);
      root.style.setProperty('--ui-font-scale', String(uiFontScale / 100));
      const selectedFontStack = toInterfaceFontStack(
        useSettingsStore.getState().uiFontFamily
      );
      if (selectedFontStack) {
        root.style.setProperty('--font-sans', selectedFontStack);
      } else {
        root.style.removeProperty('--font-sans');
      }
    };
    // 主题不等待凭据/AI 初始化；异步设置恢复后使用最新用户偏好。
    apply();
    const unsubscribe = useSettingsStore.subscribe((state, previousState) => {
      if (
        state.themePreferences !== previousState.themePreferences ||
        state.uiFontFamily !== previousState.uiFontFamily ||
        state.uiFontScale !== previousState.uiFontScale
      ) {
        apply();
      }
    });
    const unsubscribeHydration =
      useSettingsStore.persist.onFinishHydration(apply);
    media?.addEventListener('change', apply);
    return () => {
      unsubscribe();
      unsubscribeHydration();
      media?.removeEventListener('change', apply);
      for (const [index, name] of attributes.entries()) {
        const value = previous[index];
        if (value === null) root.removeAttribute(name);
        else root.setAttribute(name, value);
      }
      root.classList.toggle('dark', wasDark);
      root.style.colorScheme = colorScheme;
      if (fontStack) {
        root.style.setProperty('--font-sans', fontStack, fontStackPriority);
      } else {
        root.style.removeProperty('--font-sans');
      }
      if (fontScale) {
        root.style.setProperty('--ui-font-scale', fontScale, fontScalePriority);
      } else {
        root.style.removeProperty('--ui-font-scale');
      }
    };
  }, []);
  return children;
}
