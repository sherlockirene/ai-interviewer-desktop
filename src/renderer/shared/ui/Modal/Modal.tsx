// Modal renders a reusable dialog overlay for embedded pages.
import { X } from 'lucide-react';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { ThemePortalHostContext } from '../theme/themePortalHost';

export interface ModalProps {
  isOpen: boolean;
  title: string;
  ariaLabel: string;
  closeLabel: string;
  testId?: string;
  onClose: () => void;
  /** 弹框宽度档位；确认类弹框使用紧凑宽度。 */
  size?: 'default' | 'compact';
  /** 弹框视觉外观；原生工具型严格使用固定表面和遮罩配色。 */
  appearance?: 'default' | 'native-utility';
  /** 是否显示通用标题栏；内容自带标题层级时可关闭。 */
  showHeader?: boolean;
  /** When true, Escape key does not close the modal. */
  disableEscapeClose?: boolean;
  /** 弹框挂载范围；window 通过 Portal 避开局部布局和变换上下文。 */
  mountScope?: 'inline' | 'window';
  children: React.ReactNode;
}

export function Modal({
  isOpen,
  title,
  ariaLabel,
  closeLabel,
  testId,
  onClose,
  size = 'default',
  appearance = 'default',
  showHeader = true,
  disableEscapeClose = false,
  mountScope = 'inline',
  children,
}: ModalProps) {
  const themePortalHost = React.useContext(ThemePortalHostContext);
  const mountHost =
    !isOpen || mountScope !== 'window'
      ? undefined
      : themePortalHost !== undefined
        ? themePortalHost
        : (document.querySelector<HTMLElement>('[data-modal-mount]') ??
          document.body);
  const dialogRef = React.useRef<HTMLDialogElement | null>(null);
  const onCloseRef = React.useRef(onClose);
  const disableEscapeRef = React.useRef(disableEscapeClose);

  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    disableEscapeRef.current = disableEscapeClose;
  }, [disableEscapeClose]);

  React.useEffect(() => {
    if (!isOpen) {
      return;
    }
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    const handleKeyDown = (event: KeyboardEvent) => {
      // 只约束当前持有焦点的弹窗；不抢其他叠层的键盘事件。
      if (event.key === 'Tab' && dialog.contains(document.activeElement)) {
        const controls = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button, input, select, textarea, a[href], [tabindex], [contenteditable="true"]'
          )
        ).filter(element => {
          if (
            element.tabIndex < 0 ||
            element.matches(':disabled') ||
            element.closest('[hidden], [inert]')
          )
            return false;
          // 隐藏容器中的子控件也不可进入焦点循环。
          for (
            let ancestor: HTMLElement | null = element;
            ancestor;
            ancestor = ancestor.parentElement
          ) {
            const style = getComputedStyle(ancestor);
            if (style.display === 'none' || style.visibility === 'hidden')
              return false;
            if (ancestor === dialog) break;
          }
          return true;
        });
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (
          !first ||
          (event.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === dialog)) ||
          (!event.shiftKey && document.activeElement === last)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }
      if (event.key === 'Escape' && !disableEscapeRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    dialog.focus();
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      // 入口已删除时不恢复；另一个弹窗已获得焦点时也不抢焦点。
      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected &&
        (document.activeElement === document.body ||
          dialog.contains(document.activeElement))
      ) {
        previousFocus.focus();
      }
    };
  }, [isOpen, mountHost]);

  if (!isOpen) {
    return null;
  }

  const isNativeUtility = appearance === 'native-utility';
  const widthClass = isNativeUtility
    ? 'max-w-[480px]'
    : size === 'compact'
      ? 'max-w-lg'
      : 'max-w-4xl';
  const surfaceClass = isNativeUtility
    ? 'border-[var(--ui-border)] bg-[var(--ui-surface-popover)] shadow-[var(--ui-panel-shadow)]'
    : 'border-[var(--ui-border)] bg-[var(--ui-surface-popover)] shadow-[var(--ui-panel-shadow)] backdrop-blur';

  const handleOverlayMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  const modal = (
    <div
      className={[
        'app-no-drag fixed inset-0 z-50 flex items-center justify-center p-6',
        'bg-[var(--ui-overlay)]',
      ].join(' ')}
      onMouseDown={handleOverlayMouseDown}
      data-testid={testId}
    >
      <dialog
        ref={dialogRef}
        open
        aria-label={ariaLabel}
        tabIndex={-1}
        className={[
          'relative m-0 flex max-h-[85vh] w-full min-w-0 flex-col rounded-xl',
          'border shadow-xl',
          surfaceClass,
          widthClass,
        ].join(' ')}
      >
        {showHeader ? (
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
            <h2 className="min-w-0 select-text break-words pr-3 text-sm font-semibold text-foreground">
              {title}
            </h2>
            <button
              type="button"
              aria-label={closeLabel}
              onClick={onClose}
              className="rounded-md border border-border/60 bg-muted/30 p-2 text-foreground transition hover:bg-muted/50 active:bg-muted/60 active:border-foreground/40"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ) : null}
        <div
          className={[
            'flex-1 overflow-y-auto custom-scrollbar minimal',
            showHeader ? 'px-4 pb-4 pt-3' : 'px-6 py-5',
          ].join(' ')}
        >
          {children}
        </div>
      </dialog>
    </div>
  );
  // 窗口级弹框默认挂 body；页面声明 data-modal-mount 宿主（如视频舞台的
  // 可测量根）时改挂宿主内，保证镜头/光标能实测弹框元素位置。
  if (mountScope !== 'window') {
    return modal;
  }
  // 主题宿主未挂载时暂不渲染；就绪后仍保留同一弹框和焦点生命周期。
  return mountHost ? createPortal(modal, mountHost) : null;
}
