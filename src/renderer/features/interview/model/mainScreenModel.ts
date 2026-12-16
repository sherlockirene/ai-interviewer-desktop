// Derived models for MainScreen rendering.

import type {
  InterviewProductStatus,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type {
  MicState,
  STTState,
} from 'renderer/shared/ui/StatusBar/StatusBar';

import type { UiInputDevice } from '../hooks/main/useMainScreenState';
import type { MainScreenText } from '../text/mainScreenText';

export const SYSTEM_DEVICE_ID = 'system';

export type AudioDeviceOption = {
  id: string;
  label: string;
  isActive: boolean;
  /** 中文：用于识别默认输入设备别名的分组。 */
  groupId?: string;
};

export type StatusModel = {
  micState: MicState;
  sttState: STTState;
  micErrorMessage?: string;
  sttErrorMessage?: string;
};

export const buildAudioDevices = ({
  inputDevices,
  selectedAudioDeviceId,
  text,
}: {
  inputDevices: UiInputDevice[];
  selectedAudioDeviceId: string | null;
  text: MainScreenText;
}): AudioDeviceOption[] => {
  const activeId = selectedAudioDeviceId ?? SYSTEM_DEVICE_ID;
  const systemDevice = {
    id: SYSTEM_DEVICE_ID,
    label: text.audio.system,
    isActive: activeId === SYSTEM_DEVICE_ID,
  };
  const mapped = inputDevices.map(device => ({
    id: device.deviceId,
    label: device.label || text.audio.unknown,
    groupId: device.groupId,
    isActive: device.deviceId === activeId,
  }));
  return [systemDevice, ...mapped];
};

export const buildStatusModel = ({
  viewState,
  text,
}: {
  viewState: InterviewViewState;
  text: MainScreenText;
}): StatusModel => {
  const isRuntimeErrorStatus = isErrorStatus(viewState.status);
  // 产品状态同时承载 AI 与 STT 错误；只有 AI 为空闲时，错误才属于 STT。
  // 这里仅为保留麦克风指示灯语义，不向状态栏交付任何 AI 状态或正文。
  const isSttErrorStatus =
    isRuntimeErrorStatus && viewState.ai.status === 'idle';

  return {
    micState:
      viewState.stt.status === 'listening'
        ? 'capturing'
        : isSttErrorStatus
          ? 'error'
          : 'idle',
    sttState:
      viewState.stt.status === 'listening'
        ? 'capturing'
        : isSttErrorStatus
          ? 'error'
          : 'idle',
    micErrorMessage: isSttErrorStatus
      ? mapErrorText(viewState.status, text)
      : undefined,
    sttErrorMessage: isSttErrorStatus
      ? mapErrorText(viewState.status, text)
      : undefined,
  };
};

export const getPendingSttState = (
  viewState: InterviewViewState
): 'error' | 'capturing' | 'idle' => {
  if (viewState.status === 'permission_denied') {
    return 'error';
  }
  if (viewState.stt.status === 'listening') {
    return 'capturing';
  }
  return 'idle';
};

const isErrorStatus = (status: InterviewProductStatus): boolean =>
  status === 'permission_denied' ||
  status === 'provider_not_configured' ||
  status === 'retryable_error' ||
  status === 'fatal_error';

const mapErrorText = (
  status: InterviewProductStatus,
  text: MainScreenText
): string => {
  if (status === 'provider_not_configured') {
    return text.status.providerNotConfigured;
  }
  if (status === 'permission_denied') {
    return text.status.permissionDenied;
  }
  if (status === 'fatal_error') {
    return text.status.fatalError;
  }
  return text.status.retryableError;
};
