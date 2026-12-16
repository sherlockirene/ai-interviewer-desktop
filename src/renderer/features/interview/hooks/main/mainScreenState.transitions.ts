// Transition helpers for MainScreen UI interactions and device mapping.
import type { UiInputDevice } from './useMainScreenState';

export const collapseReplayList = (
  setIsReplayListCollapsed: (value: boolean) => void
): void => {
  setIsReplayListCollapsed(true);
};

export const expandReplayList = (
  setIsReplayListCollapsed: (value: boolean) => void
): void => {
  setIsReplayListCollapsed(false);
};

export const toUiInputDevices = (
  devices: Array<{ deviceId: string; label: string; groupId?: string }>
): UiInputDevice[] => {
  return devices.map(device => ({
    deviceId: device.deviceId,
    label: device.label,
    groupId: device.groupId,
  }));
};

export const createDeviceSignature = (devices: UiInputDevice[]): string => {
  return devices
    .map(device => `${device.deviceId}:${device.label}:${device.groupId ?? ''}`)
    .join('|');
};
