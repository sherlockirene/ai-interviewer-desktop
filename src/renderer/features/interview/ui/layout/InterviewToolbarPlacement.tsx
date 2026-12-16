// 中文：在各平台现有窗口区域放置同一面试工具栏。
import { useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { WindowToolbarSlot } from 'renderer/app/WindowToolbarSlot';

/** 中文：工具栏使用 Windows 标题栏插槽，其他平台保留系统按钮安全距离。 */
export function InterviewToolbarPlacement({
  children,
}: { children: ReactNode }) {
  const slot = useContext(WindowToolbarSlot);
  const isWindows = window.App?.runtime?.platform === 'win32';
  if (isWindows) return slot ? createPortal(children, slot) : null;
  return <header className="interview-toolbar-mac app-drag">{children}</header>;
}
