// 纯 UI 主题契约，外观与操作主题色互相独立。
/** 用户外观偏好；system 由调用方提供系统明暗值。 */
export type ThemeMode = 'light' | 'dark' | 'system';
/** 可定制操作主题色，不替换成功、警告或错误色。 */
export type ThemeAccent = 'mint' | 'blue' | 'violet';

/** UI 偏好输入；本模块不负责持久化。 */
export interface ThemePreferences {
  /** 外观偏好。 */
  readonly mode: ThemeMode;
  /** 操作和选择的主题色。 */
  readonly accent: ThemeAccent;
}

/** 已解析的可渲染主题，不包含业务状态。 */
export interface ResolvedTheme {
  /** 实际明暗外观，不再含 system。 */
  readonly mode: Exclude<ThemeMode, 'system'>;
  /** 当前操作主题色。 */
  readonly accent: ThemeAccent;
}
