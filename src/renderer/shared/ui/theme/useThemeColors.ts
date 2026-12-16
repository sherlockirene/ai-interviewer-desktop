import { type RefObject, useLayoutEffect, useState } from 'react';

/** 非 CSS 绘制组件所需的语义角色映射；色值只由中央色表提供。 */
export type ThemeColorRoles = Readonly<Record<string, `--${string}`>>;

/** @param host 真实绘制节点；读取最近主题作用域，支持脱离文档的挂载节点。 */
const readColors = <T extends ThemeColorRoles>(host: HTMLElement, roles: T) =>
  Object.fromEntries(
    Object.entries(roles).map(([key, role]) => {
      let node: HTMLElement | null = host;
      let color = '';
      while (node && !color) {
        color = getComputedStyle(node).getPropertyValue(role).trim();
        node = node.parentElement;
      }
      return [key, color];
    })
  ) as Record<keyof T, string>;

/**
 * Canvas 等非 CSS 绘制面读取中央色表，主题变化只触发原地重绘。
 * @param hostRef 绘制节点引用，不通过主题 key 重建业务组件。
 * @param roles 模块级稳定角色映射，避免随业务数据重新建立监听。
 * @param enabled 绘制面是否挂载，支持按需显示的 Canvas。
 */
export const useThemeColors = <T extends ThemeColorRoles>(
  hostRef: RefObject<HTMLElement | null>,
  roles: T,
  enabled = true
): Record<keyof T, string> | null => {
  const [colors, setColors] = useState<Record<keyof T, string> | null>(null);
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!enabled || !host) return;
    let signature = '';
    const refresh = () => {
      const next = readColors(host, roles);
      const nextSignature = JSON.stringify(next);
      if (nextSignature === signature) return;
      signature = nextSignature;
      setColors(next);
    };
    refresh();
    const observer = new MutationObserver(refresh);
    for (let node: HTMLElement | null = host; node; node = node.parentElement) {
      observer.observe(node, {
        attributes: true,
        attributeFilter: [
          'class',
          'style',
          'data-ui-theme',
          'data-theme-mode',
          'data-theme-accent',
        ],
      });
    }
    return () => observer.disconnect();
  }, [hostRef, roles, enabled]);
  return colors;
};
