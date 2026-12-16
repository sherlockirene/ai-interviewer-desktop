// 主程序内 macOS Speech 权限查询与主动授权工作流测试。
import { describe, expect, it, vi } from 'vitest';

import { shell } from 'electron';
import { requestNativeAuthorization } from '../macSpeech/permissionWorkflow';
import type { MacSpeechNativeBinding } from '../macSpeech/nativeTypes';

vi.mock('electron', () => ({
  shell: { openExternal: vi.fn().mockResolvedValue(undefined) },
}));

const status = (
  /** 中文：模拟 macOS Speech 权限状态。 */
  speech: 'authorized' | 'not_determined' | 'denied',
  /** 中文：模拟 macOS 麦克风权限状态。 */
  microphone: 'authorized' | 'not_determined' | 'denied' = 'authorized'
) => ({
  microphone,
  speech,
  micGranted: microphone === 'authorized',
  speechGranted: speech === 'authorized',
});

const createBinding = (
  initial: ReturnType<typeof status>
): MacSpeechNativeBinding => ({
  getAuthorizationStatus: vi.fn().mockResolvedValue(initial),
  requestAuthorization: vi.fn().mockResolvedValue(initial),
  listInputDevices: vi.fn().mockResolvedValue([]),
  start: vi.fn().mockResolvedValue(undefined),
  /** 中文：新 ABI 的统一音频发送导出；权限测试不使用它。 */
  sendAudio: vi.fn().mockResolvedValue(undefined),
  updateConfig: vi.fn(),
  /** 中文：新 ABI 的发送边界导出；权限测试不使用它。 */
  rotateTranscriptSegmentAtSend: vi.fn().mockReturnValue(null),
  /** 中文：保存音频原生文件协议；权限测试不使用它。 */
  transcribeFile: vi.fn(),
  /** 中文：保存音频取消协议；权限测试不使用它。 */
  cancelFileTranscription: vi.fn(),
  stop: vi.fn().mockResolvedValue(undefined),
  cancel: vi.fn().mockResolvedValue(undefined),
  shutdown: vi.fn().mockResolvedValue(undefined),
});

describe('macOS Speech permission workflow', () => {
  it('requests permission only from the explicit authorization flow', async () => {
    const binding = createBinding(status('authorized'));

    const result = await requestNativeAuthorization({ binding });

    expect(binding.requestAuthorization).toHaveBeenCalledTimes(1);
    expect(result).toEqual(status('authorized'));
  });

  it('does not open system settings from the native permission bridge', async () => {
    const binding = createBinding(status('denied', 'denied'));

    const result = await requestNativeAuthorization({ binding });

    expect(binding.requestAuthorization).toHaveBeenCalledTimes(1);
    expect(shell.openExternal).not.toHaveBeenCalled();
    expect(result).toEqual(status('denied', 'denied'));
  });
});
