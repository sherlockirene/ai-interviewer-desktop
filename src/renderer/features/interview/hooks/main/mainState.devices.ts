// Device refresh helpers for main screen state machine.
import type { MutableRefObject } from 'react';
import {
  createDeviceSignature,
  toUiInputDevices,
} from './mainScreenState.transitions';
import type { UiInputDevice } from './useMainScreenState';

export type DeviceRefreshTrigger =
  | 'initial'
  | 'devicechange'
  | 'manual'
  | 'poll';

/** 主界面双方音频设备刷新参数。 */
export type LoadMainAudioDevicesInput = {
  /** preload 暴露的浏览器音频设备接口。 */
  app: typeof window.App;
  /** 中文：当前对方音频设备 ID，必须来自同一个浏览器枚举命名空间。 */
  selectedAudioDeviceId: string | null;
  /** 更新 remote STT 设备选择。 */
  setSelectedAudioDeviceId: (value: string | null) => void;
  /** 当前 local 录音设备 ID；只能来自浏览器枚举。 */
  selectedLocalAudioDeviceId: string | null;
  /** 清理已失效的 local 录音设备选择；不负责自动选择。 */
  setLocalAudioDeviceId: (value: string | null) => void;
  /** remote 设备日志去重签名。 */
  lastDeviceSignatureRef: MutableRefObject<string>;
  /** local 设备日志去重签名。 */
  lastLocalDeviceSignatureRef: MutableRefObject<string>;
  /** 中文：设备刷新代际；旧异步刷新完成后不得覆盖新选择。 */
  refreshVersionRef: MutableRefObject<number>;
  /** 更新 remote STT 设备列表。 */
  setInputDevices: (devices: UiInputDevice[]) => void;
  /** 更新 local 浏览器录音设备列表。 */
  setLocalInputDevices: (devices: UiInputDevice[]) => void;
};

export const createLoadDevices = (input: LoadMainAudioDevicesInput) => {
  return async (trigger: DeviceRefreshTrigger) => {
    const refreshVersion = ++input.refreshVersionRef.current;
    const isCurrentRefresh = (): boolean =>
      input.refreshVersionRef.current === refreshVersion;
    const deviceApi = input.app?.audioDevices;
    const logger = input.app?.logger;
    const platform = navigator.platform || 'unknown';
    const listAudioDevices = deviceApi?.listInputDevices;
    const syncRemoteSelection = (nextDevices: UiInputDevice[]) => {
      if (!isCurrentRefresh()) {
        return;
      }
      const selectedDeviceId = input.selectedAudioDeviceId;
      if (!selectedDeviceId || selectedDeviceId === 'system') {
        return;
      }
      const exists = nextDevices.some(
        device => device.deviceId === selectedDeviceId
      );
      if (!exists) {
        input.setSelectedAudioDeviceId('system');
      }
    };
    const syncLocalSelection = (nextDevices: UiInputDevice[]) => {
      if (!isCurrentRefresh()) {
        return;
      }
      const selectedDeviceId = input.selectedLocalAudioDeviceId;
      if (!selectedDeviceId) {
        return;
      }
      const exists = nextDevices.some(
        device => device.deviceId === selectedDeviceId
      );
      if (!exists) {
        input.setLocalAudioDeviceId(null);
      }
    };
    const logDevices = (
      /** remote 或 local 业务目标。 */
      target: 'remote' | 'local',
      /** 本次枚举得到的设备列表。 */
      devices: UiInputDevice[]
    ) => {
      if (!isCurrentRefresh()) {
        return;
      }
      const signatureRef =
        target === 'remote'
          ? input.lastDeviceSignatureRef
          : input.lastLocalDeviceSignatureRef;
      const signature = createDeviceSignature(devices);
      if (signature === signatureRef.current) {
        return;
      }
      signatureRef.current = signature;
      logger?.info('audio.devices.enumerated', {
        platform,
        target,
        trigger,
        deviceCount: devices.length,
        deviceIds: devices.map(device => device.deviceId),
        deviceLabels: devices.map(device => device.label),
      });
    };
    let browserDevicesPromise: Promise<UiInputDevice[] | null> | null = null;
    const loadBrowserDevices = (): Promise<UiInputDevice[] | null> => {
      if (!browserDevicesPromise) {
        browserDevicesPromise = listAudioDevices
          ? listAudioDevices()
              .then(toUiInputDevices)
              .catch(() => null)
          : Promise.resolve(null);
      }
      return browserDevicesPromise;
    };

    // 中文：远端/本地都使用最终 getUserMedia 消费的浏览器设备 ID，禁止混入 Provider 原生 UID。
    const remoteDevices = await loadBrowserDevices();
    if (!isCurrentRefresh()) {
      return;
    }
    if (!remoteDevices || remoteDevices.length === 0) {
      // 中文：空列表或枚举失败都不能证明设备已移除，等待下一次刷新确认。
      return;
    }
    syncRemoteSelection(remoteDevices);
    input.setInputDevices(remoteDevices);
    logDevices('remote', remoteDevices);

    const localDevices = await loadBrowserDevices();
    if (!isCurrentRefresh()) {
      return;
    }
    if (!localDevices || localDevices.length === 0) {
      // 中文：空列表或枚举失败不清理己方设备，避免破坏当前录音配置。
      return;
    }
    syncLocalSelection(localDevices);
    input.setLocalInputDevices(localDevices);
    logDevices('local', localDevices);
  };
};
