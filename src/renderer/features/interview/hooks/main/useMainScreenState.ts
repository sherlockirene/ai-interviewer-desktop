// MainScreen facade hook exposing stable API over machine/selectors internals.
import type {
  InterviewUserAction,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';

import type { useInterviewReplayState } from 'renderer/features/replay';
import type { SettingsNavigationTarget } from 'shared/settingsNavigationTarget';
import { useMainScreenMachine } from './mainScreenState.machine';

export type UiInputDevice = {
  deviceId: string;
  label: string /** 中文：输入设备所属分组，可能为空。 */;
  groupId?: string;
};

export type AppModalId = 'about';

export type MainScreenState = {
  app: typeof window.App | undefined;
  viewState: InterviewViewState;
  /** 设备动作调用时读取最新公开状态，避免旧回调越过启动锁。 */
  getCurrentSttState: () => InterviewViewState['stt'];
  /** 中文：读取活动 STT 会话冻结的真实模式。 */
  getSttSessionMode?: () => string;
  /** 中文：读取当前连续识别路线是否能安全收尾一个问题轮次。 */
  canFinalizeCurrentTurn?: () => boolean;
  /** 中文：读取活动 STT 生命周期身份；每次停止重开都会变化。 */
  getSttSessionIdentity?: () => string | null;
  /** 中文：通过已有消息中心提示当前路线不支持自动提问。 */
  notifyAutomaticQuestionUnsupported?: () => void;
  replayState: ReturnType<typeof useInterviewReplayState>;
  /** 中文：对方音频设备；设备 ID 与实际 getUserMedia 采集保持一致。 */
  inputDevices: UiInputDevice[];
  /** local 录音设备；始终来自浏览器 MediaDevices。 */
  localInputDevices: UiInputDevice[];
  isReplayListCollapsed: boolean;
  activeModal: AppModalId | null;
  memoryStatus: {
    shortTermEnabled: boolean;
    longTermState: 'off' | 'on' | 'checking' | 'error';
    longTermDetail?: string;
  };
  handleUserAction: (action: InterviewUserAction) => Promise<void>;
  handleCollapseReplayList: () => void;
  handleExpandReplayList: () => void;
  setReplayListCollapsed: (value: boolean) => void;
  handleNavSelect: (id: string) => void;
  refreshAudioDevices: () => void;
  setActiveModal: (value: AppModalId | null) => void;
  /** 中文：打开独立设置页，目标只用于定位，不修改能力选择。 */
  openSettings: (target?: SettingsNavigationTarget | null) => void;
  /** 中文：返回设置前保留的页面，供首次使用引导使用。 */
  closeSettings: () => void;
};

export const useMainScreenState = (): MainScreenState => {
  return useMainScreenMachine();
};
