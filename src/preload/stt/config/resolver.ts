// Configuration defaults and normalization for preload STT capture.
import type { SttListenConfig } from 'shared/stt/types';

/** 中文：Preload 采集层使用的默认音频参数；不包含 Provider 选择。 */
export const DEFAULT_CAPTURE_CONFIG = {
  /** 中文：统一 PCM 音频的采样率。 */
  sampleRate: 16000,
  /** 中文：统一 PCM 音频的声道数。 */
  channels: 1,
  /** 中文：一次送入采集端口的音频帧大小。 */
  chunkSize: 4096,
  /** 中文：没有显式设备来源时的默认采集模式。 */
  mode: 'system' as const,
};

/** 中文：将设置边界冻结的来源配置归一化为底层采集参数。 */
export const resolveCaptureConfig = (config?: SttListenConfig) => {
  const audioSource = config?.audioSource;
  if (!audioSource) {
    throw new Error('STT audioSource is required');
  }
  const baseConfig = { ...DEFAULT_CAPTURE_CONFIG };
  const usesDeviceAudio =
    audioSource === 'microphone' || audioSource === 'audio_device';
  if (usesDeviceAudio) {
    return {
      ...baseConfig,
      mode: 'device' as const,
      /** 中文：设备采集配置继续携带设置边界冻结的中性来源。 */
      audioSource,
      ...(config?.deviceId ? { deviceId: config.deviceId } : {}),
    };
  }
  return {
    ...baseConfig,
    /** 中文：系统音频配置继续携带设置边界冻结的中性来源。 */
    audioSource,
  };
};
