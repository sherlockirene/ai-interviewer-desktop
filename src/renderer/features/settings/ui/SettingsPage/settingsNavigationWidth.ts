// 中文：集中定义设置分类侧栏宽度范围与本机偏好读写。

/** 中文：设置侧栏的像素宽度约束及键盘单步调整值。 */
export const SETTINGS_NAVIGATION_WIDTH = {
  min: 176,
  max: 320,
  default: 224,
  step: 12,
} as const;

/** 中文：设置侧栏宽度在本机浏览器存储中的键名。 */
export const SETTINGS_NAVIGATION_WIDTH_STORAGE_KEY =
  'settings-workspace-navigation-width-v1';

/**
 * 中文：将用户输入的像素宽度取整并限制在有效边界内。
 * @param width 中文：待限制的侧栏像素宽度。
 */
export function clampSettingsNavigationWidth(width: number): number {
  if (!Number.isFinite(width)) return SETTINGS_NAVIGATION_WIDTH.default;

  return Math.min(
    SETTINGS_NAVIGATION_WIDTH.max,
    Math.max(SETTINGS_NAVIGATION_WIDTH.min, Math.round(width))
  );
}

/** 中文：读取已保存宽度；存储不可用或数据无效时回到默认宽度。 */
export function readSettingsNavigationWidth(): number {
  try {
    if (typeof window === 'undefined') return SETTINGS_NAVIGATION_WIDTH.default;

    const savedWidth = window.localStorage.getItem(
      SETTINGS_NAVIGATION_WIDTH_STORAGE_KEY
    );
    if (savedWidth === null || savedWidth.trim() === '') {
      return SETTINGS_NAVIGATION_WIDTH.default;
    }

    const parsedWidth = Number(savedWidth);
    if (!Number.isFinite(parsedWidth)) return SETTINGS_NAVIGATION_WIDTH.default;

    return clampSettingsNavigationWidth(parsedWidth);
  } catch {
    return SETTINGS_NAVIGATION_WIDTH.default;
  }
}

/**
 * 中文：保存限制后的侧栏宽度；存储不可用时不影响设置页使用。
 * @param width 中文：准备保存的侧栏像素宽度。
 */
export function writeSettingsNavigationWidth(width: number): void {
  try {
    if (typeof window === 'undefined') return;

    window.localStorage.setItem(
      SETTINGS_NAVIGATION_WIDTH_STORAGE_KEY,
      String(clampSettingsNavigationWidth(width))
    );
  } catch {
    // 中文：隐私模式或存储配额异常不能阻止用户在当前页面调整布局。
  }
}
