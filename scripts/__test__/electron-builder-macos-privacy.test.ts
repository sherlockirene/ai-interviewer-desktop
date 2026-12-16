import { describe, expect, it } from 'vitest';

import builderConfig from '../../electron-builder';

describe('macOS 系统音频打包配置', () => {
  it('声明系统音频采集用途，避免已授权但音频流不可用', () => {
    const macExtendInfo = (builderConfig.mac?.extendInfo ?? {}) as Record<
      string,
      unknown
    >;

    expect(macExtendInfo.NSAudioCaptureUsageDescription).toBe(
      'Enable system audio capture for live interview transcription.'
    );
  });
});
