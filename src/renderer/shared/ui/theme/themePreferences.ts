// 主题纯解析入口，不读取 DOM、设置 Store 或 Electron。
import type { ResolvedTheme, ThemePreferences } from './themeTypes';

/** 校验持久化偏好；保留 system 意图，不存系统当前明暗。
 * @param input 外部偏好对象；无效字段独立回退并剔除额外字段。
 */
export function normalizeThemePreferences(input: unknown): ThemePreferences {
  const preferences =
    input !== null && typeof input === 'object' && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  return {
    mode:
      preferences.mode === 'system' || preferences.mode === 'light'
        ? preferences.mode
        : 'dark',
    accent:
      preferences.accent === 'blue' || preferences.accent === 'violet'
        ? preferences.accent
        : 'mint',
  };
}

/**
 * 解析 UI 偏好，非法字段独立回退到深色/青绿。
 * @param input 待校验的外部偏好，不修改原对象。
 * @param systemDark 调用方提供的系统深色状态。
 */
export function resolveThemePreferences(
  input: unknown,
  systemDark: boolean
): ResolvedTheme {
  const preferences = normalizeThemePreferences(input);
  const mode =
    preferences.mode === 'system'
      ? systemDark
        ? 'dark'
        : 'light'
      : preferences.mode === 'light'
        ? 'light'
        : 'dark';
  const accent =
    preferences.accent === 'blue' || preferences.accent === 'violet'
      ? preferences.accent
      : 'mint';
  return { mode, accent };
}
