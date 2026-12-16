// 中文：通知中心完整页面视觉实验，不写入真实历史或文件。
import {
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Download,
  FileJson,
  FileText,
  Info,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  EXAMPLE_MESSAGES,
  type PreviewMessage,
} from './notificationExperienceData';
import { ProductStageApplication } from './productStage/ProductStageApplication';
import { useNotificationPreviewAnchor } from './useNotificationPreviewAnchor';
import './notificationExperience.css';

/** 中文：场景仅决定示例初始状态，不连接正式通知或导出。 */
export function NotificationExperience({
  scene,
  themeMode = 'dark',
}: {
  /** 中文：历史、空态或提醒场景。 */ scene: 'history' | 'empty' | 'notice';
  /** 中文：跟随实验 Story 工具栏的主题。 */ themeMode?: 'dark' | 'light';
}) {
  const [items, setItems] = useState<PreviewMessage[]>(() =>
    scene === 'empty' ? [] : EXAMPLE_MESSAGES.map(item => ({ ...item }))
  );
  const [open, setOpen] = useState(scene !== 'notice');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [noticeVisible, setNoticeVisible] = useState(scene === 'notice');
  const { rootRef, anchorRef, slot } = useNotificationPreviewAnchor(
    open,
    exportOpen,
    () => { setOpen(false); setExportOpen(false); setClearConfirm(false); },
    () => setExportOpen(false)
  );
  const unread = items.filter(item => !item.read).length;
  const visible = unreadOnly ? items.filter(item => !item.read) : items;
  const markRead = (id: string) =>
    setItems(current =>
      current.map(item => (item.id === id ? { ...item, read: true } : item))
    );
  return (
    <div className="notification-experience" ref={rootRef}>
      <ProductStageApplication key={themeMode} themeMode={themeMode} />
      {slot && createPortal(<div className="notification-experience__anchor" ref={anchorRef}>
        <button
          type="button"
          className="notification-experience__bell"
          aria-label="打开通知"
          aria-expanded={open}
          onClick={() => {
            setOpen(value => !value);
            setExportOpen(false);
          }}
        >
          <Bell size={18} />
          {unread > 0 && <span>{unread}</span>}
        </button>
        {open && (
          <section
            className="notification-experience__panel"
            aria-label="通知中心"
          >
            <header className="notification-experience__header">
              <div>
                <h2>通知</h2>
                <p>{unread ? `${unread} 条未读` : '已全部读完'}</p>
              </div>
              <div className="notification-experience__header-actions">
                <div className="notification-experience__export">
                  <button
                    type="button"
                    className="notification-experience__subtle"
                    aria-label="导出记录"
                    aria-expanded={exportOpen}
                    disabled={!items.length}
                    onClick={() => setExportOpen(value => !value)}
                  >
                    <Download size={14} />
                    导出 <ChevronDown size={12} />
                  </button>
                  {exportOpen && (
                    <div className="notification-experience__menu">
                      <p>导出通知记录</p>
                      <button
                        type="button"
                        onClick={() => setExportOpen(false)}
                      >
                        <FileText size={15} />
                        <span>
                          文本 <small>便于阅读与分享</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExportOpen(false)}
                      >
                        <FileJson size={15} />
                        <span>
                          JSON <small>保留结构化信息</small>
                        </span>
                      </button>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="notification-experience__icon"
                  aria-label="关闭通知"
                  onClick={() => setOpen(false)}
                >
                  <X size={17} />
                </button>
              </div>
            </header>
            <div className="notification-experience__filters">
              <div className="notification-experience__tabs">
                <button
                  type="button"
                  data-active={!unreadOnly}
                  onClick={() => setUnreadOnly(false)}
                >
                  全部
                </button>
                <button
                  type="button"
                  data-active={unreadOnly}
                  onClick={() => setUnreadOnly(true)}
                >
                  未读 {unread > 0 && <span>{unread}</span>}
                </button>
              </div>
              <button
                type="button"
                className="notification-experience__text-action"
                disabled={!unread}
                onClick={() =>
                  setItems(current =>
                    current.map(item => ({ ...item, read: true }))
                  )
                }
              >
                <CheckCheck size={14} />
                全部已读
              </button>
            </div>
            <div className="notification-experience__scroll">
              {!visible.length ? (
                <div className="notification-experience__empty">
                  <span>
                    <Bell size={20} />
                  </span>
                  <h3>
                    {unreadOnly && items.length ? '没有未读通知' : '暂无通知'}
                  </h3>
                  <p>
                    {unreadOnly && items.length
                      ? '新的消息会出现在这里'
                      : '任务进展和需要处理的提醒会在这里显示'}
                  </p>
                </div>
              ) : (
                (['今天', '昨天'] as const).map(day => {
                  const group = visible.filter(item => item.day === day);
                  if (!group.length) return null;
                  return (
                    <div key={day} className="notification-experience__group">
                      <div className="notification-experience__date">{day}</div>
                      {group.map(item => {
                        const Icon =
                          item.level === 'success'
                            ? CircleCheck
                            : item.level === 'info'
                              ? Info
                              : CircleAlert;
                        return (
                          <article
                            key={item.id}
                            className="notification-experience__item"
                            data-unread={!item.read}
                          >
                            <span
                              className="notification-experience__item-icon"
                              data-level={item.level}
                            >
                              <Icon size={16} />
                            </span>
                            <div className="notification-experience__body">
                              <div className="notification-experience__item-heading">
                                <h3>{item.title}</h3>
                                {!item.read && (
                                  <span className="notification-experience__unread" />
                                )}
                              </div>
                              <p className="notification-experience__description">
                                {item.description}
                              </p>
                              <p className="notification-experience__context">
                                {item.context}
                                {item.count && item.count > 1
                                  ? ` · 重复 ${item.count} 次`
                                  : ''}
                              </p>
                              <div className="notification-experience__item-actions">
                                {item.action && (
                                  <button
                                    type="button"
                                    onClick={() => markRead(item.id)}
                                  >
                                    {item.action}{' '}
                                    <span aria-hidden="true">↗</span>
                                  </button>
                                )}
                                {!item.read && (
                                  <button
                                    type="button"
                                    aria-label={`标记${item.title}已读`}
                                    title="标记已读"
                                    onClick={() => markRead(item.id)}
                                  >
                                    <Check size={14} />
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
            <footer className="notification-experience__footer">
              <span>记录保存在本机</span>
              {clearConfirm ? (
                <div>
                  <span>确定清空？</span>
                  <button type="button" onClick={() => setClearConfirm(false)}>
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setItems([]);
                      setClearConfirm(false);
                    }}
                  >
                    清空
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!items.length}
                  onClick={() => setClearConfirm(true)}
                >
                  <Trash2 size={13} />
                  清空记录
                </button>
              )}
            </footer>
          </section>
        )}
      </div>, slot)}
      {noticeVisible && (
        <div className="notification-experience__toast">
          <span className="notification-experience__toast-icon">
            <CircleAlert size={17} />
          </span>
          <div>
            <strong>模拟面试出题失败</strong>
            <p>回答已保存，可返回会话重试。</p>
            <button
              type="button"
              onClick={() => {
                setNoticeVisible(false);
                setOpen(true);
              }}
            >
              前往处理 ↗
            </button>
          </div>
          <button
            type="button"
            aria-label="关闭提醒"
            onClick={() => setNoticeVisible(false)}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
