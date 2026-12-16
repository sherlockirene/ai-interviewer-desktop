// Audio device enumeration API for renderer usage.

import { listAudioInputDevices } from '../../lib/audio/devices/listAudioInputDevices';
import { formatPreloadError } from '../utils/formatPreloadError';

/**
 * Create the audio devices API surface exposed to the renderer.
 */
export const createAudioDevicesAPI = () => {
  return {
    listInputDevices: async () => {
      if (!navigator.mediaDevices?.enumerateDevices) {
        throw new Error('Media device enumeration not available');
      }

      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        return listAudioInputDevices(devices);
      } catch (error) {
        throw new Error(formatPreloadError(error));
      }
    },
  };
};
