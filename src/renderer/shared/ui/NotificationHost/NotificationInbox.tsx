// 中文：可复用的通知入口与历史面板，记录和计时由通知中心负责。
import {
  Bell,
  Check,
  CheckCheck,
  CircleAlert,
  CircleCheck,
  Download,
  Info,
  Trash2,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { NotificationInboxProps } from './notificationInboxTypes';
import './notificationInbox.css';

export function NotificationInbox({
  items,
  text,
  initialOpen = false,
  onMarkRead,
  onMarkAllRead,
  onClear,
  onAction,
  onExport,
  exportError,
}: NotificationInboxProps) {
  const [open, setOpen] = useState(initialOpen);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const unreadCount = items.filter(item => !item.read).length;
  const visible = unreadOnly ? items.filter(item => !item.read) : items;
  const close = () => {
    setOpen(false);
    setExportOpen(false);
    setConfirmClear(false);
    trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (exportOpen) {
        setExportOpen(false);
        return;
      }
      setOpen(false);
      setConfirmClear(false);
      trigger.current?.focus();
    };
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !host.current?.contains(event.target)
      ) {
        setOpen(false);
        setExportOpen(false);
        setConfirmClear(false);
      }
    };
    window.addEventListener('keydown', dismiss);
    window.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', dismiss);
      window.removeEventListener('pointerdown', outside);
    };
  }, [open, exportOpen]);

  return (
    <div ref={host} className="notification-inbox app-no-drag">
      <button
        ref={trigger}
        type="button"
        className="notification-inbox-trigger"
        aria-label={`${text.open} (${text.unreadCount(unreadCount)})`}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="notification-inbox-badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>
      {open ? (
        <dialog
          open
          id={panelId}
          aria-label={text.title}
          className="notification-inbox-panel"
        >
          <header className="notification-inbox-header">
            <div className="notification-inbox-heading">
              <h2>{text.title}</h2>
              <span>{text.unreadCount(unreadCount)}</span>
            </div>
            {onExport ? (
              <div className="notification-inbox-export">
                <button
                  type="button"
                  className="notification-inbox-text-button"
                  aria-label={text.export}
                  disabled={items.length === 0}
                  onClick={() => setExportOpen(!exportOpen)}
                >
                  <Download size={14} aria-hidden="true" />
                  {text.export}
                </button>
                {exportOpen ? (
                  <div className="notification-inbox-export-menu">
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        onExport('text');
                      }}
                    >
                      {text.exportText}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        onExport('json');
                      }}
                    >
                      {text.exportJson}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
            <button
              ref={closeButton}
              type="button"
              className="notification-inbox-icon"
              aria-label={text.close}
              onClick={close}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </header>
          <div className="notification-inbox-toolbar">
            <div
              role="tablist"
              aria-label={text.title}
              className="notification-inbox-tabs"
            >
              {[false, true].map(value => (
                <button
                  key={String(value)}
                  type="button"
                  role="tab"
                  aria-selected={unreadOnly === value}
                  tabIndex={unreadOnly === value ? 0 : -1}
                  onKeyDown={event => {
                    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
                      return;
                    event.preventDefault();
                    setUnreadOnly(!value);
                    const next =
                      event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
                        value ? 'button:first-child' : 'button:last-child'
                      );
                    next?.focus();
                  }}
                  onClick={() => setUnreadOnly(value)}
                >
                  {value ? text.unread : text.all}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="notification-inbox-text-button"
              disabled={unreadCount === 0}
              onClick={onMarkAllRead}
            >
              <CheckCheck size={14} aria-hidden="true" />
              {text.markAllRead}
            </button>
          </div>
          {exportError ? (
            <output className="notification-inbox-export-error">
              {exportError}
            </output>
          ) : null}
          <div className="notification-inbox-content custom-scrollbar minimal">
            {visible.length === 0 ? (
              <div className="notification-inbox-empty">
                <Bell size={24} aria-hidden="true" />
                <h3>
                  {unreadOnly && items.length
                    ? text.readTitle
                    : text.emptyTitle}
                </h3>
                <p>
                  {unreadOnly && items.length
                    ? text.readDescription
                    : text.emptyDescription}
                </p>
              </div>
            ) : (
              <ul className="notification-inbox-list">
                {visible.map((item, index) => {
                  const Icon =
                    item.level === 'success'
                      ? CircleCheck
                      : item.level === 'info'
                        ? Info
                        : CircleAlert;
                  return (
                    <Fragment key={item.id}>
                      {item.dateGroup &&
                      item.dateGroup !== visible[index - 1]?.dateGroup ? (
                        <li className="notification-inbox-date">
                          {item.dateGroup}
                        </li>
                      ) : null}
                      <li
                        key={item.id}
                        data-unread={!item.read}
                        className="notification-inbox-item"
                      >
                        <div className="notification-inbox-item-symbol">
                          <Icon size={17} aria-hidden="true" />
                        </div>
                        <div className="notification-inbox-item-body">
                          <div className="notification-inbox-item-heading">
                            <h3>{item.title}</h3>
                            <span>{item.timeLabel}</span>
                          </div>
                          {item.contextLabel ? (
                            <p className="notification-inbox-context">
                              {item.contextLabel}
                            </p>
                          ) : null}
                          <p className="notification-inbox-message">
                            {item.message}
                          </p>
                          <div className="notification-inbox-item-actions">
                            {[item.action, item.secondaryAction]
                              .filter(action => action !== undefined)
                              .map(action => (
                                <button
                                  key={action.id}
                                  type="button"
                                  className="notification-inbox-action"
                                  onClick={() => onAction(item.id, action)}
                                >
                                  {action.label}
                                </button>
                              ))}
                            {item.occurrences > 1 ? (
                              <span>{text.repeated(item.occurrences)}</span>
                            ) : null}
                            {!item.read ? (
                              <button
                                type="button"
                                className="notification-inbox-icon notification-inbox-read"
                                aria-label={text.markRead}
                                title={text.markRead}
                                onClick={() => onMarkRead(item.id)}
                              >
                                <Check size={14} aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    </Fragment>
                  );
                })}
              </ul>
            )}
          </div>
          <footer className="notification-inbox-footer">
            {confirmClear ? (
              <div className="notification-inbox-confirm">
                <p>{text.clearHint}</p>
                <div>
                  <button
                    type="button"
                    className="notification-inbox-text-button"
                    onClick={() => setConfirmClear(false)}
                  >
                    {text.cancel}
                  </button>
                  <button
                    type="button"
                    className="notification-inbox-action"
                    onClick={() => {
                      onClear();
                      setConfirmClear(false);
                    }}
                  >
                    {text.confirmClear}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <span>{text.retention}</span>
                <button
                  type="button"
                  className="notification-inbox-text-button"
                  disabled={items.length === 0}
                  onClick={() => setConfirmClear(true)}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  {text.clear}
                </button>
              </>
            )}
          </footer>
        </dialog>
      ) : null}
    </div>
  );
}
