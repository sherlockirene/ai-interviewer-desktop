import type { InterviewMode } from 'renderer/application/domain/interviewMode/interviewModeTypes';
import { getInterviewSessionKind } from 'renderer/application/domain/interviewMode/interviewSessionKind';
import { openNotificationSession } from 'renderer/application/domain/notification/core/notificationSessionNavigation';
// mainNotifications centralizes Main screen notification helper wrappers.
import type { NotificationHostActionInput } from 'renderer/shared/ui/NotificationHost/NotificationHost';

import {
  createMainNotificationActionHandler,
  syncMainReauthNotifications,
} from './mainNotificationHandlers';

type MainNotificationDeps = Parameters<
  typeof createMainNotificationActionHandler
>[0];

type MainNotificationSyncInput = Parameters<
  typeof syncMainReauthNotifications
>[0];

/** 中文：打开通知关联会话，并确保模拟面试使用面试者模式。 */
export function createNotificationSessionOpener(input: {
  /** 中文：现有会话选择服务。 */
  service: {
    selectSession(id: string): Promise<void>;
    getViewState(): {
      selectedSession?: {
        id: string;
        metadata?: Record<string, unknown>;
      } | null;
    };
  };
  /** 中文：当前面试视角和切换锁。 */
  interviewMode: InterviewMode;
  modeLocked: boolean;
  /** 中文：调用既有模式切换和失败反馈。 */
  setMode(mode: InterviewMode): void;
  onUnavailable(): void;
  onLocked?(): void;
}) {
  return async (
    /** 中文：通知关联的会话标识。 */ id: string
  ): Promise<boolean> => {
    if (input.modeLocked) {
      input.onLocked?.();
      return false;
    }
    const opened = await openNotificationSession(id, {
      selectSession: value => input.service.selectSession(value),
      getViewState: () => input.service.getViewState(),
      onUnavailable: input.onUnavailable,
    });
    const session = input.service.getViewState().selectedSession;
    if (
      opened &&
      input.interviewMode === 'interviewer' &&
      getInterviewSessionKind(session?.metadata) === 'mock'
    )
      input.setMode('interviewee');
    return opened;
  };
}

export const createMainNotificationHandler = (deps: MainNotificationDeps) => {
  return (input: NotificationHostActionInput): void => {
    createMainNotificationActionHandler(deps)(input);
  };
};

export const syncMainNotificationState = (
  input: MainNotificationSyncInput
): void => {
  syncMainReauthNotifications(input);
};
