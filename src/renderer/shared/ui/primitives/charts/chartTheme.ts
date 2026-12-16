// ECharts 不解析 CSS 变量；此适配器仅处理图表明确声明的语义颜色。

/** 图表允许读取的中央色表角色；不包含组件私有颜色或业务数据。 */
const CHART_THEME_ROLES = [
  '--ui-text-primary',
  '--ui-text-secondary',
  '--ui-text-subtle',
  '--ui-surface-base',
  '--ui-surface-card',
  '--ui-surface-raised',
  '--ui-surface-popover',
  '--ui-border',
  '--ui-control-track',
  '--ui-action',
  '--ui-status-success',
  '--ui-status-warning',
  '--ui-status-error',
  '--ui-status-info',
  '--chart-1',
  '--chart-2',
  '--chart-3',
  '--chart-4',
  '--chart-5',
  '--chart-6',
  '--chart-7',
  '--ui-chart-grid',
  '--ui-chart-wash',
  '--ui-chart-info-wash',
  '--ui-chart-heat-low',
  '--ui-chart-heat-mid',
  '--ui-chart-heat-high',
] as const;

/** 当前图表作用域的浏览器计算色值，不在 JS 中复制明暗调色板。 */
export type ChartPalette = Record<(typeof CHART_THEME_ROLES)[number], string>;

/** @param host 真实图表容器，继承最近 ThemeScope 或全局主题。 */
export const readChartPalette = (host: HTMLElement): ChartPalette => {
  const style = window.getComputedStyle(host);
  return Object.fromEntries(
    CHART_THEME_ROLES.map(role => [role, style.getPropertyValue(role).trim()])
  ) as ChartPalette;
};

/** ECharts 和 ZRender 中可以声明颜色的字段，排除标题、ID、数值等业务字段。 */
const COLOR_FIELDS = new Set([
  'color',
  'fill',
  'stroke',
  'borderColor',
  'backgroundColor',
  'shadowColor',
  'textBorderColor',
  'textShadowColor',
]);

/**
 * 图表公共提示层只补齐展示颜色，不改变启用状态、触发方式或 formatter。
 * @param option 调用方原始配置，允许冻结和复用；绝不原地修改。
 */
export const withChartTooltipTheme = <T extends object>(option: T): T => {
  const apply = (tooltip: unknown): unknown => {
    if (Array.isArray(tooltip)) return tooltip.map(apply);
    if (!tooltip || typeof tooltip !== 'object') return tooltip;
    const original = tooltip as Record<string, unknown>;
    return {
      backgroundColor: 'var(--ui-surface-popover)',
      borderColor: 'var(--ui-border)',
      ...original,
      textStyle: {
        color: 'var(--ui-text-primary)',
        ...(original.textStyle && typeof original.textStyle === 'object'
          ? original.textStyle
          : {}),
      },
    };
  };
  const tooltip = (option as Record<string, unknown>).tooltip;
  return tooltip ? { ...option, tooltip: apply(tooltip) } : option;
};

/**
 * 转换显式语义色并保持未变化的对象引用；不修改调用方的配置和数据。
 * @param value 原始图表配置或自定义绘制结果。
 * @param palette 当前作用域的中央计算色表。
 * @param colorField 当前字段是否为颜色，支持渐变色和仪表盘分段数组。
 */
export const resolveChartTheme = <T>(
  value: T,
  palette: ChartPalette,
  colorField = false
): T => {
  if (typeof value === 'string' && colorField) {
    const match = /^var\((--[\w-]+)\)$/.exec(value);
    const color = match && palette[match[1] as keyof ChartPalette];
    return (color || value) as T;
  }
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const next = value.map(item =>
      resolveChartTheme(item, palette, colorField)
    );
    return (
      next.some((item, index) => item !== value[index]) ? next : value
    ) as T;
  }
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  const entries = Object.entries(value).map(([key, item]) => {
    // 仅包装绘制回调；formatter、点击函数等保持原引用和原语义。
    if (key === 'renderItem' && typeof item === 'function') {
      return [
        key,
        function (this: unknown, ...args: unknown[]) {
          return resolveChartTheme(item.apply(this, args), palette);
        },
      ];
    }
    return [key, resolveChartTheme(item, palette, COLOR_FIELDS.has(key))];
  });
  const original = value as Record<string, unknown>;
  return (
    entries.some(([key, item]) => original[key as string] !== item)
      ? Object.fromEntries(entries)
      : value
  ) as T;
};
