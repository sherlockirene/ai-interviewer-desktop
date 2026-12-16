// 中文：为 SVG 图表读取界面字体偏好，并将字号比例应用于绘制文字。

/** 中文：共享图表当前生效的字体栈与字号比例。 */
export interface ChartTypography {
  /** 中文：沿用界面选择的系统字体栈。 */
  fontFamily: string;
  /** 中文：全局字号比例，例如 130% 对应 1.3。 */
  scale: number;
}

/** 中文：从图表宿主的计算样式读取字体设置，支持正式界面与局部预览。 */
export const readChartTypography = (
  /** 中文：ECharts 挂载节点，用于读取继承后的字体变量。 */
  host: HTMLElement
): ChartTypography => {
  const view = host.ownerDocument.defaultView;
  if (!view) return { fontFamily: 'sans-serif', scale: 1 };

  const hostStyle = view.getComputedStyle(host);
  const rootStyle = view.getComputedStyle(host.ownerDocument.documentElement);
  const fontFamily =
    hostStyle.getPropertyValue('--font-sans').trim() ||
    hostStyle.fontFamily.trim() ||
    rootStyle.getPropertyValue('--font-sans').trim() ||
    'sans-serif';
  const rawScale =
    hostStyle.getPropertyValue('--ui-font-scale').trim() ||
    rootStyle.getPropertyValue('--ui-font-scale').trim();
  const parsedScale = Number.parseFloat(rawScale);

  return {
    fontFamily,
    scale: Number.isFinite(parsedScale) && parsedScale > 0 ? parsedScale : 1,
  };
};

/** 中文：这些字段承载业务数据或可执行逻辑，不作为图表文字样式遍历。 */
const NON_STYLE_OPTION_KEYS = new Set([
  'data',
  'dataset',
  'source',
  'dimensions',
  'encode',
  'formatter',
  'renderItem',
]);

/** 中文：未显式设置字号的 ECharts 文本使用的设计基准值。 */
const DEFAULT_CHART_FONT_SIZE = 12;

/** 中文：以最多两位小数缩放字号，避免浮点尾差进入 ECharts 配置。 */
const scaleChartFontSize = (
  /** 中文：组件定义的像素字号或共享默认字号。 */
  fontSize: number,
  /** 中文：用户选择的界面字号比例。 */
  scale: number
): number => Number((fontSize * scale).toFixed(2));

/** 中文：仅克隆普通配置对象；函数、业务数据和非普通实例保持原引用。 */
const adaptOptionValue = (
  /** 中文：待遍历的 ECharts 配置值。 */
  value: unknown,
  /** 中文：当前配置节点对应的字号设置。 */
  typography: ChartTypography
): unknown => {
  if (Array.isArray(value)) {
    return value.map(item => adaptOptionValue(item, typography));
  }
  if (!value || typeof value !== 'object') return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;

  const source = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(source)) {
    result[key] = NON_STYLE_OPTION_KEYS.has(key)
      ? child
      : adaptOptionValue(child, typography);
  }

  if (typeof source.fontSize === 'number' && Number.isFinite(source.fontSize)) {
    result.fontSize = scaleChartFontSize(source.fontSize, typography.scale);
    result.fontFamily = typography.fontFamily;
  }
  return result;
};

/** 中文：复制配置后注入全局字体，并缩放所有显式 ECharts 字号，不改调用方对象。 */
export const applyChartTypography = <T>(
  /** 中文：各图表提供的原始配置，字号为设计基准值。 */
  option: T,
  /** 中文：当前界面计算得到的字体偏好。 */
  typography: ChartTypography
): T => {
  const adapted = adaptOptionValue(option, typography);
  if (!adapted || typeof adapted !== 'object' || Array.isArray(adapted)) {
    return adapted as T;
  }

  const result = adapted as Record<string, unknown>;
  const textStyle =
    result.textStyle && typeof result.textStyle === 'object'
      ? (result.textStyle as Record<string, unknown>)
      : {};
  const fontSize =
    typeof textStyle.fontSize === 'number'
      ? textStyle.fontSize
      : scaleChartFontSize(DEFAULT_CHART_FONT_SIZE, typography.scale);
  return {
    ...result,
    textStyle: {
      ...textStyle,
      fontFamily: typography.fontFamily,
      fontSize,
    },
  } as T;
};
