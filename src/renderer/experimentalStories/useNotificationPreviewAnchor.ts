// 中文：将实验通知放入真实工具栏插槽，管理弹层的外部点击和键盘关闭。
import { useEffect, useRef, useState } from 'react';

/** 中文：只管理演示布局，不改变真实通知中心。 */
export function useNotificationPreviewAnchor(
  /** 中文：通知面板当前是否展开。 */ open: boolean,
  /** 中文：导出菜单当前是否展开。 */ exportOpen: boolean,
  /** 中文：关闭通知面板。 */ close: () => void,
  /** 中文：关闭导出菜单。 */ closeExport: () => void
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let currentSlot: HTMLElement | null = null;
    const update = () => {
      const nextSlot = root.querySelector<HTMLElement>('.interview-toolbar__actions .notification-inbox');
      if (nextSlot === currentSlot) return;
      currentSlot = nextSlot;
      setSlot(nextSlot);
    };
    const observer = new MutationObserver(update);
    observer.observe(root, { childList: true, subtree: true });
    update();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!open) return;
    const pointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !anchorRef.current?.contains(event.target)) close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (exportOpen) closeExport();
      else close();
    };
    window.addEventListener('pointerdown', pointer);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', pointer); window.removeEventListener('keydown', key); };
  }, [open, exportOpen, close, closeExport]);
  return { rootRef, anchorRef, slot };
}
