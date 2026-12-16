// Action adapters for notification host interactions.
import type { NotificationMessage } from 'renderer/application/domain/notification/types/notificationTypes';
import type { NotificationHostActionInput } from '../NotificationHost';

export const useNotificationActions = (input: {
  onDismiss: (id: string) => void;
  onAction: (payload: NotificationHostActionInput) => void;
  onPauseAutoDismiss: (id: string, reason?: string) => void;
  onResumeAutoDismiss: (id: string, reason?: string) => void;
}) => {
  const dismiss = (messageId: string) => {
    input.onDismiss(messageId);
  };

  const runAction = (message: NotificationMessage) => {
    const action = message.action;
    if (!action) {
      return;
    }
    input.onAction({
      messageId: message.id,
      actionId: action.id,
    });
  };

  const pause = (messageId: string, reason?: string) => {
    input.onPauseAutoDismiss(messageId, reason);
  };

  const resume = (messageId: string, reason?: string) => {
    input.onResumeAutoDismiss(messageId, reason);
  };

  return {
    dismiss,
    runAction,
    pause,
    resume,
  };
};
