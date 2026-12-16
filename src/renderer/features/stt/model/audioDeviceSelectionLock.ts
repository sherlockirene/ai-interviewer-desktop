// 音频来源只允许在识别彻底停止后修改，旧 UI 回调也读取最新状态。
import type { SttState } from 'renderer/application/types/InterviewApplicationTypes';

export const isAudioDeviceSelectionLocked = (state: SttState): boolean =>
  state.status === 'listening' ||
  state.operation === 'starting' ||
  state.operation === 'stopping';

/** 保留原设置动作；拒绝在启动/识别/停止过程中更换来源。 */
export const createStoppedAudioDeviceSetter =
  <T>(getState: () => SttState, setValue: (value: T) => void) =>
  (value: T): void => {
    if (!isAudioDeviceSelectionLocked(getState())) setValue(value);
  };
