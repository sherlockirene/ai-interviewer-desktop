// src/lib/ai/stream/streamThrottleStore.ts
import {
  DEFAULT_STREAM_THROTTLE_SETTINGS,
  type StreamThrottleSettings,
} from './streamThrottleConfig';

// 导入 Zustand store
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

export const getStreamThrottleSettings = (): StreamThrottleSettings => {
  // 从 Zustand store 获取，返回副本以防止外部修改
  const state = useSettingsStore.getState();
  return { ...(state.streamThrottleSettings ?? DEFAULT_STREAM_THROTTLE_SETTINGS) };
};

export const setStreamThrottleSettings = (
  settings: StreamThrottleSettings
): void => {
  // 使用 Zustand action 更新
  const state = useSettingsStore.getState();
  state.updateStreamThrottleSettings(settings);
};

// 用于测试的 reset 函数
export const resetStreamThrottleSettings = (): void => {
  const state = useSettingsStore.getState();
  state.updateStreamThrottleSettings(DEFAULT_STREAM_THROTTLE_SETTINGS);
};
