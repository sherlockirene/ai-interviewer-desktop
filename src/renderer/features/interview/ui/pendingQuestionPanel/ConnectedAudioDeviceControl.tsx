// 中文：把现有采集遥测和双方设备动作连接到统一音频控件。
import { createContext, useContext, useSyncExternalStore } from 'react';
import {
  type LocalAudioSubscription,
  useLocalAudioInput,
} from 'renderer/features/interview/hooks/useLocalAudioInput';
import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';
import {
  getSttLevelTelemetrySnapshot,
  subscribeSttLevelTelemetry,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';
import { AudioDeviceControl } from './AudioDeviceControl';

/** 中文：主页面注入的对方设备与己方录音订阅，不创建新的音频采集流。 */
export interface AudioDeviceContextValue {
  /** 中文：对方音频的候选设备。 */
  remoteDevices: {
    id: string;
    label: string;
    isActive: boolean;
    groupId?: string;
  }[];
  /** 中文：采集中锁定设备和己方开关。 */
  locked: boolean;
  /** 中文：对方来源权限状态与恢复动作。 */
  remotePermission?: SttSourcePermissionState;
  onRemotePermission?: () => void | Promise<void>;
  /** 中文：现有对方设备选择及设备刷新动作。 */
  onRemoteDeviceChange: (id: string) => void;
  onRefresh: () => void;
  /** 中文：订阅已经启动的己方录音 PCM；仅供电平显示。 */
  subscribeLocal?: LocalAudioSubscription;
}
export const AudioDeviceContext = createContext<AudioDeviceContextValue | null>(
  null
);

/** 中文：己方现有设备设置和实时采集状态。 */
export interface ConnectedAudioDeviceControlProps {
  /** 中文：当前采集状态与己方开关。 */
  listening: boolean;
  localEnabled: boolean;
  /** 中文：当前双方设备身份和己方候选设备。 */
  localDeviceId: string | null;
  remoteDeviceId: string | null;
  localDevices: { deviceId: string; label: string; groupId?: string }[];
  /** 中文：己方权限状态和恢复动作。 */
  localPermission?: SttSourcePermissionState;
  onLocalPermission?: () => void | Promise<void>;
  /** 中文：己方设备与开关的现有动作。 */
  onLocalEnabledChange: (enabled: boolean) => void;
  onLocalDeviceChange: (id: string | null) => void;
}
export function ConnectedAudioDeviceControl(
  props: ConnectedAudioDeviceControlProps
) {
  const context = useContext(AudioDeviceContext);
  const remoteSnapshot = useSyncExternalStore(
    subscribeSttLevelTelemetry,
    getSttLevelTelemetrySnapshot,
    getSttLevelTelemetrySnapshot
  );
  const local = useLocalAudioInput(
    context?.subscribeLocal,
    props.listening && props.localEnabled
  );
  if (!context) return null;
  return (
    <AudioDeviceControl
      {...props}
      remoteDevices={context.remoteDevices}
      locked={context.locked}
      remoteLevel={remoteSnapshot.level}
      localLevel={local.level}
      onRemoteDeviceChange={context.onRemoteDeviceChange}
      onRefresh={context.onRefresh}
      remotePermission={context.remotePermission}
      onRemotePermission={context.onRemotePermission}
    />
  );
}
