// 中文：完整应用中的通知弹窗演示，控件只发送隔离的示例通知。
import { useEffect, useRef, useState } from 'react';
import { runNotificationPopupDemo } from './notificationPopupDemoAnimation';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import type { NotificationLevel } from 'renderer/application/domain/notification/types/notificationTypes';
import { ProductStageApplication } from './productStage/ProductStageApplication';
import './notificationPopupFullApp.css';

interface NotificationPopupFullAppProps {
  /** 中文：通过实验故事工具栏切换完整应用主题。 */
  themeMode?: 'light' | 'dark';
}

export function NotificationPopupFullApp({
  themeMode = 'dark',
}: NotificationPopupFullAppProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const demo = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState(
    '可连续触发，点击通知上的关闭或展开查看动效'
  );
  const ids = useRef(new Set<string>());
  const sequence = useRef(0);
  const clear = () => {
    const center = getNotificationRuntime().center;
    for (const id of ids.current) center.dismiss(id);
    ids.current.clear();
  };
  useEffect(
    () => () => {
      demo.current?.abort();
      if (ids.current.size) clear();
    },
    []
  );
  const show = (level: NotificationLevel, temporary = false) => {
    const number = ++sequence.current;
    const descriptions: Record<string, string> = {
      error: '大语言模型配置不可用，请在设置中检查所选服务、模型或凭据。',
      warning: '向量模型暂时不可用，请检查服务连接。',
      success: '提取已完成，可以继续准备面试。',
    };
    const result = getNotificationRuntime().center.notify({
      level,
      code: `storybook_popup_${number}`,
      message: descriptions[level],
      dedupeKey: `storybook-popup-${number}`,
      ttlMs: temporary ? 4000 : null,
      ...(level === 'error'
        ? { action: { id: 'open_settings' as const, label: '打开设置' } }
        : {}),
    });
    ids.current.add(result.id);
  };
  const toggleDemo = () => {
    if (demo.current) {
      demo.current.abort();
      demo.current = null;
      setRunning(false);
      setStatus('演示已停止，可手动操作');
      return;
    }
    if (!rootRef.current || !cursorRef.current) return;
    const controller = new AbortController();
    demo.current = controller;
    setRunning(true);
    void runNotificationPopupDemo({
      root: rootRef.current,
      cursor: cursorRef.current,
      signal: controller.signal,
      show,
      clear,
      status: setStatus,
    })
      .catch(error => {
        if (!controller.signal.aborted)
          setStatus(`演示未能完成：${String(error)}`);
      })
      .finally(() => {
        if (demo.current === controller) {
          demo.current = null;
          setRunning(false);
        }
      });
  };
  return (
    <div ref={rootRef} className="notification-popup-demo">
      <ProductStageApplication themeMode={themeMode} />
      <span
        ref={cursorRef}
        className="notification-popup-demo__cursor"
        aria-hidden="true"
      />
      <aside
        className="notification-popup-demo__controls"
        aria-label="通知动效预览控制"
      >
        <strong>通知动效预览</strong>
        <span aria-live="polite">{status}</span>
        <div>
          <button type="button" onClick={toggleDemo}>
            {running ? '停止演示' : '自动演示'}
          </button>
          <button type="button" onClick={() => show('error')}>
            显示错误
          </button>
          <button type="button" onClick={() => show('warning')}>
            显示警告
          </button>
          <button type="button" onClick={() => show('success', true)}>
            显示短暂提示
          </button>
          <button
            type="button"
            onClick={() =>
              rootRef.current
                ?.querySelector<HTMLButtonElement>(
                  '[data-testid="notification-banner-item"] .notification-close, [data-testid="notification-toast-item"] .notification-close'
                )
                ?.click()
            }
          >
            播放关闭动效
          </button>
          <button type="button" onClick={clear}>
            清除预览通知
          </button>
        </div>
      </aside>
    </div>
  );
}
