// Tests for start-time runtime config resolution in STT batch controller.
import { describe, expect, it } from 'vitest';
import { resolveStartRuntimeConfig } from '../../capture/startRuntimeConfig';

describe('startRuntimeConfig', () => {
  it('prefers tuning capture window over sentenceWindowSec', () => {
    const result = resolveStartRuntimeConfig({
      config: {
        sentenceWindowSec: 15,
        sttTuningConfig: {
          captureWindowSec: 20,
        },
      },
      defaults: {
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
        vadEngine: 'energy',
        vadCompactEnabled: true,
      },
    });
    expect(result.sentenceWindowConfig.windowSeconds).toBe(20);
  });

  it('uses explicit vad overrides and device source', () => {
    const result = resolveStartRuntimeConfig({
      config: {
        /** 中文：测试显式冻结设备音频来源。 */
        audioSource: 'audio_device',
        deviceId: 'mic-1',
        vadEngine: 'silero',
        vadCompactEnabled: false,
      },
      defaults: {
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
        vadEngine: 'energy',
        vadCompactEnabled: true,
      },
    });
    expect(result.sentenceVadConfig.engine).toBe('silero');
    expect(result.sentenceVadConfig.compactEnabled).toBe(false);
    expect(result.captureSource).toBe('device');
  });

  it('显式系统音频来源优先于残留的设备标识', () => {
    const result = resolveStartRuntimeConfig({
      config: {
        /** 中文：来源已经在设置边界冻结为系统音频。 */
        audioSource: 'system_audio',
        /** 中文：模拟旧配置残留的设备标识，不能改变来源。 */
        deviceId: 'legacy-device',
      },
      defaults: {
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
        vadEngine: 'energy',
        vadCompactEnabled: true,
      },
    });

    expect(result.captureSource).toBe('system');
  });

  it('falls back to defaults when config is absent', () => {
    const result = resolveStartRuntimeConfig({
      defaults: {
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
        vadEngine: 'energy',
        vadCompactEnabled: true,
      },
    });
    expect(result.sentenceWindowConfig).toEqual({
      windowSeconds: 60,
      trimLeadingSilence: true,
      minSpeechMs: 300,
    });
    expect(result.sentenceVadConfig).toEqual({
      engine: 'energy',
      compactEnabled: true,
    });
    expect(result.captureSource).toBe('system');
  });
});
