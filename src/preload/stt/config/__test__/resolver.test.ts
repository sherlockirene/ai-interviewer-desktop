import { describe, expect, it } from 'vitest';
import { resolveCaptureConfig } from '../resolver';

describe('STT capture resolver', () => {
  it('显式系统音频来源不被残留设备标识覆盖', () => {
    expect(
      resolveCaptureConfig({
        /** 中文：来源已在设置边界冻结为系统音频。 */
        audioSource: 'system_audio',
        /** 中文：模拟旧配置中遗留的设备标识。 */
        deviceId: 'legacy-device',
      })
    ).toMatchObject({ mode: 'system', audioSource: 'system_audio' });
    expect(
      resolveCaptureConfig({
        /** 中文：来源已在设置边界冻结为系统音频。 */
        audioSource: 'system_audio',
        /** 中文：模拟旧配置中遗留的设备标识。 */
        deviceId: 'legacy-device',
      })
    ).not.toHaveProperty('deviceId');
  });

  it('保留设备来源的完整身份，不把 microphone 和 audio_device 降成旧 mode', () => {
    expect(
      resolveCaptureConfig({
        /** 中文：来源已在设置边界冻结为麦克风。 */
        audioSource: 'microphone',
        /** 中文：设备来源使用的实际设备标识。 */
        deviceId: 'mic-1',
      })
    ).toMatchObject({
      mode: 'device',
      audioSource: 'microphone',
      deviceId: 'mic-1',
    });
  });

  it('没有冻结来源时拒绝生成采集配置', () => {
    expect(() =>
      resolveCaptureConfig({
        /** 中文：模拟没有经过设置路由边界的旧采集参数。 */
        language: 'zh-CN',
      })
    ).toThrow('audioSource');
  });
});
