// Unit tests for audio input device normalization.
import { describe, expect, it } from 'vitest';

import { listAudioInputDevices } from '../listAudioInputDevices';

describe('listAudioInputDevices', () => {
  it('filters to audio inputs and normalizes labels', () => {
    const devices = [
      { deviceId: 'mic-1', kind: 'audioinput', label: 'Mic One' },
      { deviceId: 'spk-1', kind: 'audiooutput', label: 'Speaker' },
      { deviceId: 'mic-2', kind: 'audioinput', label: '' },
      { deviceId: '', kind: 'audioinput', label: 'Missing ID' },
    ];

    const result = listAudioInputDevices(devices);

    expect(result).toEqual([
      {
        deviceId: 'mic-1',
        label: 'Mic One',
        groupId: undefined,
        kind: 'audioinput',
      },
      {
        deviceId: 'mic-2',
        label: 'Audio Input 1',
        groupId: undefined,
        kind: 'audioinput',
      },
    ]);
  });
});
