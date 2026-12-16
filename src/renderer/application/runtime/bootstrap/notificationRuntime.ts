// Runtime singleton wiring for renderer notification center.
import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import {
  type CapabilityFeedbackBinding,
  type CapabilitySelectionFailure,
  bindSelectedCapabilityFeedback,
  notifyCapabilitySelectionFailure,
} from 'renderer/application/domain/providers/capabilityAvailabilityFeedback';
import { bindAiTaskTerminalNotifications } from 'renderer/application/flows/ai/aiTaskTerminalNotification';
import { getAiTaskUserFacingStateRegistry } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

type NotificationRuntime = {
  center: NotificationCenter;
  /** 中文：释放公共 AI 终态到消息中心的订阅。 */
  disposeAiTerminalBinding: () => void;
  /** 中文：释放已选能力健康反馈的公共订阅。 */
  disposeCapabilityBinding: () => void;
  /** 中文：根据稳定认证会话状态开关 Server 能力自动健康检查。 */
  setCapabilityFeedbackAuthenticated: (authenticated: boolean) => void;
};

let runtimeInstance: NotificationRuntime | null = null;

/**
 * Returns the singleton notification runtime.
 */
export const getNotificationRuntime = (): NotificationRuntime => {
  if (runtimeInstance) {
    return runtimeInstance;
  }
  let storage: Storage | undefined;
  try {
    storage = window.localStorage;
  } catch {
    /* 存储不可用时继续使用内存通知。 */
  }
  const center = new NotificationCenter(storage);
  const capabilityBinding: CapabilityFeedbackBinding =
    bindSelectedCapabilityFeedback(useSettingsStore, center);
  runtimeInstance = {
    center,
    disposeCapabilityBinding: capabilityBinding.dispose,
    setCapabilityFeedbackAuthenticated:
      capabilityBinding.setServerFeedbackEnabled,
    disposeAiTerminalBinding: bindAiTaskTerminalNotifications({
      registry: getAiTaskUserFacingStateRegistry(),
      notificationCenter: center,
    }),
  };
  return runtimeInstance;
};

/** 中文：显式选择失败始终反馈；不受自动健康转换去重影响。 */
export const reportCapabilitySelectionFailure = (
  /** 中文：用户实际操作的能力安全摘要。 */
  failure: CapabilitySelectionFailure
): void =>
  notifyCapabilitySelectionFailure(
    getNotificationRuntime().center,
    useSettingsStore.getState(),
    failure
  );

/**
 * Resets notification runtime cache for story/test isolation.
 */
export const resetNotificationRuntimeForStories = (): void => {
  runtimeInstance?.disposeAiTerminalBinding();
  runtimeInstance?.disposeCapabilityBinding();
  runtimeInstance?.center.dispose();
  runtimeInstance = null;
};
