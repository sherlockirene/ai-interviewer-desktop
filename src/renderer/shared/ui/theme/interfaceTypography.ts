// 中文：界面字体偏好只影响常规 UI 字体栈，代码区域继续使用独立等宽字体。

/** 中文：本地字体 API 返回的最小元数据；应用不读取字体二进制内容。 */
interface LocalFontMetadata {
  /** 中文：操作系统登记的字体家族名称。 */
  family?: unknown;
}

/** 中文：Chromium 本地字体读取能力的最小窗口类型。 */
interface LocalFontAccessWindow extends Window {
  /** 中文：由 Chromium 提供，调用时读取系统已安装字体元数据。 */
  queryLocalFonts?: () => Promise<LocalFontMetadata[]>;
}

/** 中文：界面字号按 5% 步进调节；根字号、间距标尺和代码字体保持独立。 */
export const INTERFACE_FONT_SCALE_OPTIONS = [
  { value: 90, percentage: 90 },
  { value: 95, percentage: 95 },
  { value: 100, percentage: 100 },
  { value: 105, percentage: 105 },
  { value: 110, percentage: 110 },
  { value: 115, percentage: 115 },
  { value: 120, percentage: 120 },
  { value: 125, percentage: 125 },
  { value: 130, percentage: 130 },
] as const;

/** 中文：离散字号的刻度值；最小、默认与最大值供正式 UI 共用。 */
export const INTERFACE_FONT_SCALE_MARKS = [90, 100, 110, 120, 130] as const;
export const INTERFACE_FONT_SCALE_STEP = 5;
export const DEFAULT_INTERFACE_FONT_SCALE = 100;
export const INTERFACE_FONT_SCALE_MIN = INTERFACE_FONT_SCALE_OPTIONS[0].value;
export const INTERFACE_FONT_SCALE_MAX =
  INTERFACE_FONT_SCALE_OPTIONS[INTERFACE_FONT_SCALE_OPTIONS.length - 1].value;

/** 中文：全局界面字号比例，以百分比数字保存并用于主题根节点缩放。 */
export type InterfaceFontScale =
  (typeof INTERFACE_FONT_SCALE_OPTIONS)[number]['value'];

/** 中文：旧版本持久化档位到新比例值的兼容映射。 */
const LEGACY_INTERFACE_FONT_SCALE_MAP = {
  compact: 90,
  standard: 100,
  large: 110,
} as const;

/**
 * 中文：校验字号百分比并迁移旧档位，未知值安全回退到 100%。
 * @param value 中文：待校验的字号比例或旧版本档位值。
 */
export function normalizeInterfaceFontScale(
  value: unknown
): InterfaceFontScale {
  if (
    typeof value === 'number' &&
    INTERFACE_FONT_SCALE_OPTIONS.some(option => option.value === value)
  ) {
    return value as InterfaceFontScale;
  }
  if (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(LEGACY_INTERFACE_FONT_SCALE_MAP, value)
  ) {
    return LEGACY_INTERFACE_FONT_SCALE_MAP[
      value as keyof typeof LEGACY_INTERFACE_FONT_SCALE_MAP
    ];
  }
  return DEFAULT_INTERFACE_FONT_SCALE;
}

/** 中文：字体家族最长字符数，避免异常持久化值进入全局样式。 */
const MAX_INTERFACE_FONT_FAMILY_LENGTH = 160;

/**
 * 中文：归一化设置中保存的字体家族名称；空值表示跟随系统默认字体。
 * @param value 中文：来自设置持久化或字体目录的待校验值。
 */
export function normalizeInterfaceFontFamily(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const family = value.replace(/\p{Cc}/gu, '').trim();
  if (!family || family.length > MAX_INTERFACE_FONT_FAMILY_LENGTH) return null;
  return family;
}

/**
 * 中文：创建应用界面使用的 CSS 字体栈，不改变代码与快捷键的等宽字体。
 * @param value 中文：用户选择的系统字体家族；空值表示使用主题框架默认栈。
 */
export function toInterfaceFontStack(value: unknown): string | null {
  const family = normalizeInterfaceFontFamily(value);
  if (!family) return null;
  const escapedFamily = family.replace(/[\\"]/g, '\\$&');
  return `"${escapedFamily}", ui-sans-serif, system-ui, sans-serif`;
}

/**
 * 中文：读取系统已安装字体家族名并去重排序；不读取字体文件或字形数据。
 * @returns 中文：按本地化字母顺序排列的字体家族名。
 * @throws 中文：运行环境不支持本地字体 API 时抛出明确的能力错误。
 */
export async function listInstalledSystemFonts(): Promise<string[]> {
  if (typeof window === 'undefined') {
    throw new Error('local-font-access-unavailable');
  }
  const queryLocalFonts = (window as LocalFontAccessWindow).queryLocalFonts;
  if (typeof queryLocalFonts !== 'function') {
    throw new Error('local-font-access-unavailable');
  }

  const fonts = await queryLocalFonts.call(window);
  const families = new Set<string>();
  for (const font of fonts) {
    const family = normalizeInterfaceFontFamily(font?.family);
    if (family) families.add(family);
  }
  return [...families].sort((left, right) =>
    left.localeCompare(right, undefined, { sensitivity: 'base' })
  );
}
