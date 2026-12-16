import { describe, expect, it } from 'vitest';
import { compareAudioInputDevices } from '../audioDeviceIdentity';

describe('双方音频设备身份', () => {
  const devices = [
    { deviceId: 'default', groupId: 'g1' },
    { deviceId: 'mic-a', groupId: 'g1' },
    { deviceId: 'mic-b', groupId: 'g2' },
  ];
  it('识别相同 ID 和能确认的默认设备别名', () => {
    expect(compareAudioInputDevices('mic-a', 'mic-a', devices)).toBe('same');
    expect(compareAudioInputDevices('default', 'mic-a', devices)).toBe('same');
    expect(compareAudioInputDevices('default', 'mic-b', devices)).toBe('different');
  });
  it('默认输入变更后按最新枚举重新判断', () => {
    expect(compareAudioInputDevices('default', 'mic-b', devices)).toBe('different');
    expect(compareAudioInputDevices('default', 'mic-b', [{ deviceId: 'default', groupId: 'g2' }, ...devices.slice(1)])).toBe('same');
  });
  it('缺少分组身份时不凭名称推断，系统音频单独处理', () => {
    expect(compareAudioInputDevices('default', 'mic-a', [{ deviceId: 'default' }, { deviceId: 'mic-a' }])).toBe('unknown');
    expect(compareAudioInputDevices('system', 'mic-a', devices)).toBe('different');
  });
});
