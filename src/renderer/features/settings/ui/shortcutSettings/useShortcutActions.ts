import { useEffect, useCallback, useRef } from 'react';
import i18next from 'i18next';
import type { ShortcutActionId } from 'shared/shortcut/types';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { SHORTCUT_HANDLER_ERROR_NOTIFICATION } from 'renderer/application/domain/notification/mappings/shared/notificationMappingCatalog';

type ActionHandler = () => void;

export type UseShortcutActionsOptions = {
  notificationCenter?: NotificationCenter;
};

export function useShortcutActions(options?: UseShortcutActionsOptions) {
  const handlersRef = useRef(new Map<ShortcutActionId, ActionHandler>());
  const notificationCenterRef = useRef(options?.notificationCenter);
  notificationCenterRef.current = options?.notificationCenter;

  const registerHandler = useCallback((actionId: ShortcutActionId, handler: ActionHandler) => {
    handlersRef.current.set(actionId, handler);
    return () => { handlersRef.current.delete(actionId); };
  }, []);

  useEffect(() => {
    const shortcutApi = window.App?.shortcut;
    if (!shortcutApi?.onActionTriggered) {
      return () => undefined;
    }
    const unsubscribe = shortcutApi.onActionTriggered(({ actionId }) => {
      const handler = handlersRef.current.get(actionId as ShortcutActionId);
      if (handler) {
        try {
          handler();
        } catch (err) {
          // Prevent one broken handler from killing the IPC listener
          console.error('[shortcut] handler error:', actionId, err);
          notificationCenterRef.current?.notify({
            ...SHORTCUT_HANDLER_ERROR_NOTIFICATION,
            message: i18next.t('shortcut.handlerErrorWithAction', {
              ns: 'notification',
              defaultValue: `快捷键操作 (${actionId}) 执行失败，请重试。`,
              actionId,
            }) || `快捷键操作 (${actionId}) 执行失败，请重试。`,
          });
        }
      }
    });
    return unsubscribe;
  }, []);

  return { registerHandler };
}
