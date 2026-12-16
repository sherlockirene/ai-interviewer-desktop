// Presentational notification list for banner and toast surfaces.
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLayoutEffect, useRef, useState } from 'react';
import { useNotificationSwipe } from './useNotificationSwipe';
import { NotificationToast, animateToastExit } from './NotificationToast';

import type { NotificationMessage } from 'renderer/application/domain/notification/types/notificationTypes';
import { resolveNotificationTranslation } from '../resolveNotificationTranslation';
import { pickLevelIcon } from './notificationHostIcon';

type NotificationListProps = {
  /** 中文：当前可见的持久提醒，按消息中心优先级顺序排列。 */
  visibleBanners: NotificationMessage[];
  /** 中文：超出可见堆叠数量、可在通知历史查看的提醒数量。 */
  bannerOverflowCount: number;
  dismissableCount: number;
  visibleToasts: NotificationMessage[];
  overflowCount: number;
  text: {
    close: string;
    overflow: (count: number) => string;
    hostAriaLabel: string;
    bannerAriaLabel: string;
    toastAriaLabel: string;
    expand: string;
    collapse: string;
    dismissAll: string;
  };
  dismiss: (messageId: string) => void;
  dismissAll: () => void;
  dismissBanners: () => void;
  runAction: (message: NotificationMessage) => void;
  pause: (messageId: string, reason?: string) => void;
  resume: (messageId: string, reason?: string) => void;
};

export const NotificationList = ({
  visibleBanners,
  bannerOverflowCount,
  dismissableCount,
  visibleToasts,
  overflowCount,
  text,
  dismiss,
  dismissAll,
  dismissBanners,
  runAction,
  pause,
  resume,
}: NotificationListProps) => {
  useTranslation('notification');
  const [expanded, setExpanded] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const stackCount = visibleBanners.length + bannerOverflowCount;
  const displayedBanners = expanded
    ? visibleBanners
    : visibleBanners.slice(0, 1);
  // Animate a non-interactive visual copy while the real notification is dismissed immediately.
  const animateDismiss = (element: HTMLElement) => {
    if (
      typeof element.animate === 'function' &&
      !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      const rect = element.getBoundingClientRect();
      const ghost = element.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-testid');
      for (const child of ghost.querySelectorAll(
        '[data-testid], [data-notification-id]'
      )) {
        child.removeAttribute('data-testid');
        child.removeAttribute('data-notification-id');
      }
      ghost.setAttribute('aria-hidden', 'true');
      ghost.inert = true;
      Object.assign(ghost.style, {
        position: 'fixed',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        zIndex: '9999',
        pointerEvents: 'none',
        margin: '0',
        transform: 'none',
        animation: 'none',
      });
      const layer = document.createElement('div');
      Object.assign(layer.style, {
        position: 'fixed',
        inset: '0',
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: '9999',
      });
      layer.appendChild(ghost);
      document.body.appendChild(layer);
      const animation = ghost.animate(
        [
          {
            opacity: Number(element.style.opacity || 1),
            transform: 'translateX(0)',
          },
          { opacity: 0, transform: 'translateX(100px) scale(.97)' },
        ],
        { duration: 220, easing: 'cubic-bezier(.4,0,1,1)' }
      );
      animation.finished.then(
        () => layer.remove(),
        () => layer.remove()
      );
    }
  };
  const dismissAnimated = (messageId: string, element: HTMLElement) => {
    animateDismiss(element);
    dismiss(messageId);
  };
  const dismissAllAnimated = () => {
    const items = hostRef.current?.querySelectorAll<HTMLElement>(
      '[data-testid="notification-banner-item"], [data-testid="notification-toast-item"]'
    );
    for (const element of items ?? []) {
      if (element.dataset.testid === 'notification-toast-item') {
        element.dataset.dismissAnimated = 'true';
        animateToastExit(element);
      } else animateDismiss(element);
    }
    dismissAll();
  };
  const swipe = useNotificationSwipe(
    (id, element) => {
      animateDismiss(element);
      if (!expanded && stackCount > 1) dismissBanners();
      else dismiss(id);
    },
    !expanded && stackCount > 1
  );
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const handleWheel = (event: WheelEvent) => {
      const item = (event.target as Element).closest<HTMLElement>(
        '[data-testid="notification-banner-item"]'
      );
      const id = item?.dataset.notificationId;
      if (item && id) swipe.onWheel(event, item, id);
    };
    host.addEventListener('wheel', handleWheel, { passive: false });
    return () => host.removeEventListener('wheel', handleWheel);
  });
  const previousPositions = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    const items = hostRef.current?.querySelectorAll<HTMLElement>(
      '[data-notification-id]'
    );
    for (const item of items ?? []) {
      const id = item.dataset.notificationId;
      if (!id) continue;
      const top = item.getBoundingClientRect().top;
      next.set(id, top);
      const previous = previousPositions.current.get(id);
      const offset = previous === undefined ? 0 : previous - top;
      if (
        offset &&
        !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches &&
        typeof item.animate === 'function'
      ) {
        item.animate(
          [
            { transform: `translateY(${offset}px)` },
            { transform: 'translateY(0)' },
          ],
          { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }
        );
      }
    }
    previousPositions.current = next;
  }, [visibleBanners, visibleToasts, expanded]);
  const resolveMessage = (message: NotificationMessage): string =>
    resolveNotificationTranslation(message.messageTranslation, message.message);
  const resolveActionLabel = (
    /** 中文：仅解析当前通知的公开动作文案，不改变动作分发标识。 */
    action: NonNullable<NotificationMessage['action']>
  ): string =>
    resolveNotificationTranslation(action.labelTranslation, action.label);

  return (
    <div
      ref={hostRef}
      className="app-no-drag pointer-events-none absolute inset-0 z-60"
      aria-label={text.hostAriaLabel}
      data-testid="notification-host"
    >
      {visibleBanners.length > 0 ||
      visibleToasts.length > 0 ||
      overflowCount > 0 ? (
        <div
          data-testid="notification-top-region"
          className="pointer-events-none absolute right-6 top-20 flex max-h-[calc(100%-96px)] w-[calc(100%-48px)] max-w-120 flex-col gap-2 overflow-x-hidden overflow-y-auto p-3"
        >
          {visibleToasts.length > 0 || overflowCount > 0 ? (
            <section
              className={['flex w-full flex-col items-end gap-2'].join(' ')}
              aria-label={text.toastAriaLabel}
              data-testid="notification-toast-stack"
            >
              {visibleBanners.length === 0 && dismissableCount > 1 ? (
                <button
                  type="button"
                  className="notification-dismiss-all pointer-events-auto"
                  data-testid="notification-dismiss-all"
                  onClick={dismissAllAnimated}
                >
                  <X size={14} aria-hidden="true" />
                  <span>{text.dismissAll}</span>
                </button>
              ) : null}
              {visibleToasts.map(message => (
                <NotificationToast
                  key={message.id}
                  message={message}
                  closeLabel={text.close}
                  dismiss={dismiss}
                  runAction={runAction}
                  pause={pause}
                  resume={resume}
                />
              ))}
              {overflowCount > 0 ? (
                <article
                  className={[
                    'pointer-events-none rounded-lg border border-border/60',
                    'bg-[var(--ui-surface-card)] px-3 py-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-primary)]',
                    'backdrop-blur shadow-sm',
                  ].join(' ')}
                  data-testid="notification-toast-overflow"
                >
                  <span className="select-text">
                    {text.overflow(overflowCount)}
                  </span>
                </article>
              ) : null}
            </section>
          ) : null}{' '}
          {visibleBanners.length > 0 ? (
            <section
              className="pointer-events-auto flex w-full flex-col gap-2"
              aria-label={text.bannerAriaLabel}
              data-testid="notification-banner"
            >
              <div
                className={[
                  'notification-banner-stack',
                  !expanded && stackCount > 1 ? 'is-collapsed' : '',
                ].join(' ')}
              >
                {displayedBanners.map(message => (
                  <article
                    key={message.id}
                    data-testid="notification-banner-item"
                    data-notification-level={message.level}
                    data-notification-id={message.id}
                    tabIndex={!expanded && stackCount > 1 ? 0 : undefined}
                    onKeyDown={event => {
                      if (
                        event.target === event.currentTarget &&
                        !expanded &&
                        stackCount > 1 &&
                        (event.key === 'Enter' || event.key === ' ')
                      ) {
                        event.preventDefault();
                        setExpanded(true);
                      }
                    }}
                    onClick={event => {
                      if (swipe.consumeClick()) return;
                      if (
                        !expanded &&
                        stackCount > 1 &&
                        !(event.target as Element).closest('button') &&
                        !window.getSelection()?.toString()
                      )
                        setExpanded(true);
                    }}
                    onPointerDown={event =>
                      swipe.onPointerDown(event, message.id)
                    }
                    onPointerMove={swipe.onPointerMove}
                    onPointerUp={swipe.onPointerUp}
                    onPointerCancel={swipe.onPointerCancel}
                    onFocusCapture={() => pause(message.id, 'focus')}
                    onBlurCapture={event => {
                      if (
                        !event.currentTarget.contains(
                          event.relatedTarget as Node | null
                        )
                      ) {
                        resume(message.id, 'focus');
                      }
                    }}
                    className="notification-surface pointer-events-auto"
                  >
                    <span className="notification-symbol">
                      {pickLevelIcon(message.level)}
                    </span>
                    <p
                      className="notification-body select-text"
                      title={resolveMessage(message)}
                    >
                      {resolveMessage(message)}
                    </p>
                    <div className="notification-actions">
                      {message.action ? (
                        <button
                          type="button"
                          onClick={() => runAction(message)}
                          className={[
                            'rounded-md border border-current/25 px-2 py-1 text-[length:var(--ui-font-size-11px)]',
                            'text-current transition hover:bg-[var(--ui-neutral-hover)]',
                          ].join(' ')}
                        >
                          <span className="select-text">
                            {resolveActionLabel(message.action)}
                          </span>
                        </button>
                      ) : null}
                      {message.secondaryAction ? (
                        <button
                          type="button"
                          onClick={() =>
                            runAction({
                              ...message,
                              action: message.secondaryAction,
                            })
                          }
                          className={[
                            'rounded-md border border-current/25 px-2 py-1 text-[length:var(--ui-font-size-11px)]',
                            'text-current transition hover:bg-[var(--ui-neutral-hover)]',
                          ].join(' ')}
                        >
                          <span className="select-text">
                            {resolveActionLabel(message.secondaryAction)}
                          </span>
                        </button>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={event => {
                        const surface = event.currentTarget.closest('article');
                        if (surface) dismissAnimated(message.id, surface);
                      }}
                      aria-label={text.close}
                      className="notification-close"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </article>
                ))}
              </div>
              <div className="notification-stack-controls">
                {dismissableCount > 1 ? (
                  <button
                    type="button"
                    className="notification-dismiss-all"
                    data-testid="notification-dismiss-all"
                    onClick={dismissAllAnimated}
                    aria-label={text.dismissAll}
                    title={text.dismissAll}
                  >
                    <X size={14} aria-hidden="true" />
                    <span>{text.dismissAll}</span>
                  </button>
                ) : null}
                {stackCount > 1 ? (
                  <button
                    type="button"
                    className="notification-stack-toggle"
                    data-testid="notification-stack-toggle"
                    aria-expanded={expanded}
                    onClick={event => {
                      if (expanded) {
                        const items = event.currentTarget
                          .closest('section')
                          ?.querySelectorAll<HTMLElement>(
                            '[data-testid="notification-banner-item"]'
                          );
                        items?.forEach((item, index) => {
                          if (
                            index === 0 ||
                            typeof item.animate !== 'function' ||
                            window.matchMedia?.(
                              '(prefers-reduced-motion: reduce)'
                            ).matches
                          )
                            return;
                          const rect = item.getBoundingClientRect();
                          const ghost = item.cloneNode(true) as HTMLElement;
                          ghost.removeAttribute('data-testid');
                          ghost.setAttribute('aria-hidden', 'true');
                          ghost.inert = true;
                          Object.assign(ghost.style, {
                            position: 'fixed',
                            left: `${rect.left}px`,
                            top: `${rect.top}px`,
                            width: `${rect.width}px`,
                            height: `${rect.height}px`,
                            zIndex: '9999',
                            pointerEvents: 'none',
                            margin: '0',
                          });
                          document.body.appendChild(ghost);
                          const animation = ghost.animate(
                            [
                              { opacity: 1, transform: 'translateY(0)' },
                              {
                                opacity: 0,
                                transform: 'translateY(-18px) scale(.98)',
                              },
                            ],
                            { duration: 160, easing: 'ease-in' }
                          );
                          animation.finished.then(
                            () => ghost.remove(),
                            () => ghost.remove()
                          );
                        });
                      }
                      setExpanded(value => !value);
                    }}
                  >
                    {expanded
                      ? text.collapse
                      : `${stackCount} · ${text.expand}`}
                  </button>
                ) : null}
              </div>
              {expanded && bannerOverflowCount > 0 ? (
                <output
                  data-testid="notification-banner-overflow"
                  className="self-end rounded-md bg-[var(--ui-surface-card)] px-2 py-1 text-[length:var(--ui-font-size-11px)] text-muted-foreground"
                >
                  {text.overflow(bannerOverflowCount)}
                </output>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
