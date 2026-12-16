// Filters and normalizes audio input devices for capture selection.
import type { AudioInputDevice } from 'shared/audio/types';

export type RawMediaDevice = {
  deviceId: string;
  kind: string;
  label?: string;
  groupId?: string;
};

/**
 * Maps raw media devices into normalized audio input options.
 */
export function listAudioInputDevices(
  devices: RawMediaDevice[],
): AudioInputDevice[] {
  let fallbackIndex = 1;

  return devices
    .filter((device) => device.kind === 'audioinput' && device.deviceId)
    .map((device) => {
      const label =
        device.label?.trim() || `Audio Input ${fallbackIndex++}`;

      return {
        deviceId: device.deviceId,
        label,
        groupId: device.groupId,
        kind: 'audioinput',
      };
    });
}
