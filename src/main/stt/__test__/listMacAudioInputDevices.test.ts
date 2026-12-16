// macOS 输入设备枚举只委托进程内原生模块的契约测试。
import { describe, expect, it, vi } from 'vitest';

import { listMacAudioInputDevices } from '../listMacAudioInputDevices';
import type { MacSpeechNativeBinding } from '../macSpeech/nativeTypes';

const createBinding = (): MacSpeechNativeBinding => ({
  getAuthorizationStatus: vi.fn(),
  requestAuthorization: vi.fn(),
  listInputDevices: vi.fn().mockResolvedValue([
    { deviceId: 'builtin', label: 'MacBook Microphone' },
  ]),
  start: vi.fn(),
  /** 中文：新 ABI 的统一音频发送导出；设备枚举测试不使用它。 */
  sendAudio: vi.fn().mockResolvedValue(undefined),
  updateConfig: vi.fn(),
  /** 中文：新 ABI 的发送边界导出；设备枚举测试不使用它。 */
  rotateTranscriptSegmentAtSend: vi.fn().mockReturnValue(null),
  /** 中文：保存音频原生文件协议；设备枚举测试不使用它。 */
  transcribeFile: vi.fn(),
  /** 中文：保存音频取消协议；设备枚举测试不使用它。 */
  cancelFileTranscription: vi.fn(),
  stop: vi.fn(),
  cancel: vi.fn(),
  shutdown: vi.fn(),
});

describe('listMacAudioInputDevices', () => {
  it('returns devices from the shared native binding', async () => {
    const binding = createBinding();

    await expect(listMacAudioInputDevices(binding)).resolves.toEqual([
      { deviceId: 'builtin', label: 'MacBook Microphone' },
    ]);
    expect(binding.listInputDevices).toHaveBeenCalledTimes(1);
  });
});
