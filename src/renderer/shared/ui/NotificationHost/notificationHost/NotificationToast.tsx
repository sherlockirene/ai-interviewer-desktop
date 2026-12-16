// 中文：短暂提示在卸载时保留只读视觉副本，避免影响消息真实到期时间。
import { X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { NotificationMessage } from 'renderer/application/domain/notification/types/notificationTypes';
import { resolveNotificationTranslation } from '../resolveNotificationTranslation';
import { pickLevelIcon } from './notificationHostIcon';

export function animateToastExit(element: HTMLElement, previousRect?: DOMRect) {
  if (
    typeof element.animate !== 'function' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
    return;
  const rect = previousRect ?? element.getBoundingClientRect();
  const ghost = element.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('data-testid');
  ghost.removeAttribute('data-notification-id');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    zIndex: '9999',
    margin: '0',
    pointerEvents: 'none',
    animation: 'none',
    transform: 'none',
  });
  document.body.appendChild(ghost);
  const animation = ghost.animate(
    [
      { opacity: 1, transform: 'translateY(0)' },
      { opacity: 0, transform: 'translateY(-8px) scale(.98)' },
    ],
    { duration: 220, easing: 'cubic-bezier(.4,0,1,1)' }
  );
  animation.finished.then(
    () => ghost.remove(),
    () => ghost.remove()
  );
}

interface NotificationToastProps {
  message: NotificationMessage;
  closeLabel: string;
  dismiss: (id: string) => void;
  runAction: (message: NotificationMessage) => void;
  pause: (id: string, reason?: string) => void;
  resume: (id: string, reason?: string) => void;
}

export function NotificationToast({
  message,
  closeLabel,
  dismiss,
  runAction,
  pause,
  resume,
}: NotificationToastProps) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (!element || element.dataset.dismissAnimated === 'true') return;
      const rect = element.getBoundingClientRect();
      queueMicrotask(() => {
        if (!element.isConnected && element.dataset.dismissAnimated !== 'true')
          animateToastExit(element, rect);
      });
    };
  }, []);
  return (
    <article
      ref={ref}
      data-testid="notification-toast-item"
      data-notification-id={message.id}
      data-notification-level={message.level}
      className="notification-surface notification-toast pointer-events-auto w-full"
      onMouseEnter={() => pause(message.id, 'hover')}
      onMouseLeave={() => resume(message.id, 'hover')}
      onFocusCapture={() => pause(message.id, 'focus')}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          resume(message.id, 'focus');
      }}
    >
      <span className="notification-symbol">
        {pickLevelIcon(message.level)}
      </span>
      <p className="notification-body select-text">
        {resolveNotificationTranslation(
          message.messageTranslation,
          message.message
        )}
      </p>
      <div className="notification-actions">
        {[message.action, message.secondaryAction].map((action, index) =>
          action ? (
            <button
              key={`${action.id}-${index}`}
              type="button"
              onClick={() => runAction({ ...message, action })}
              className="rounded-md border border-current/25 px-2 py-1 text-[length:var(--ui-font-size-11px)] text-current transition hover:bg-[var(--ui-neutral-hover)]"
            >
              <span className="select-text">
                {resolveNotificationTranslation(
                  action.labelTranslation,
                  action.label
                )}
              </span>
            </button>
          ) : null
        )}
      </div>
      <button
        type="button"
        onClick={() => {
          if (ref.current) {
            ref.current.dataset.dismissAnimated = 'true';
            animateToastExit(ref.current);
          }
          dismiss(message.id);
        }}
        aria-label={closeLabel}
        className="notification-close"
      >
        <X size={13} aria-hidden="true" />
      </button>
    </article>
  );
}
