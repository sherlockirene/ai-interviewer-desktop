// Notification runtime subscription hook for MainScreen-level UI rendering.
import { useCallback, useEffect, useState } from 'react';
import type {
  NotificationHistoryRecord,
  NotificationMessage,
} from 'renderer/application/domain/notification/types/notificationTypes';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';

export type UseNotificationState = {
  messages: NotificationMessage[];
  /** 中文：同一通知中心的安全历史，不含旧请求正文。 */
  history: NotificationHistoryRecord[];
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearHistory: () => void;
  /** 中文：只为真正展示的提示计算有效阅读时间。 */
  setVisibleMessages: (ids: readonly string[]) => void;
  dismiss: (id: string) => void;
  pauseAutoDismiss: (id: string, reason?: string) => void;
  resumeAutoDismiss: (id: string, reason?: string) => void;
};

/**
 * Subscribes MainScreen UI to the shared notification center state.
 */
export const useNotificationState = (): UseNotificationState => {
  const runtime = getNotificationRuntime();
  const [state, setState] = useState(() => runtime.center.getState());

  useEffect(() => {
    return runtime.center.subscribe(state => {
      setState(state);
    });
  }, [runtime]);
  useEffect(() => {
    const sync = () =>
      runtime.center.setForeground(
        document.visibilityState === 'visible' && document.hasFocus()
      );
    sync();
    window.addEventListener('focus', sync);
    window.addEventListener('blur', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('blur', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [runtime]);
  const markRead = useCallback(
    (id: string) => runtime.center.markRead(id),
    [runtime]
  );
  const markAllRead = useCallback(
    () => runtime.center.markAllRead(),
    [runtime]
  );
  const clearHistory = useCallback(
    () => runtime.center.clearHistory(),
    [runtime]
  );
  const setVisibleMessages = useCallback(
    (ids: readonly string[]) => runtime.center.setVisibleMessages(ids),
    [runtime]
  );

  const dismiss = useCallback(
    (id: string) => {
      runtime.center.dismiss(id);
    },
    [runtime]
  );

  const pauseAutoDismiss = useCallback(
    (id: string, reason?: string) => {
      runtime.center.pauseAutoDismiss(id, reason);
    },
    [runtime]
  );

  const resumeAutoDismiss = useCallback(
    (id: string, reason?: string) => {
      runtime.center.resumeAutoDismiss(id, reason);
    },
    [runtime]
  );

  return {
    ...state,
    markRead,
    markAllRead,
    clearHistory,
    setVisibleMessages,
    dismiss,
    pauseAutoDismiss,
    resumeAutoDismiss,
  };
};
