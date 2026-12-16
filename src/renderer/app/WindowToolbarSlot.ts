// 中文：窗口框架向当前页面提供标题栏插槽，避免重复绘制标题栏。
import { createContext } from 'react';

/** 中文：Windows 标题栏内可供页面挂载工具栏的节点。 */
export const WindowToolbarSlot = createContext<HTMLElement | null>(null);
