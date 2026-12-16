// Capture input contract for system/device audio sources.
import type { AudioCaptureConfig, AudioChunk } from 'shared/audio/types';

export type AudioDataListener = (chunk: AudioChunk) => void;

export type AudioInput = {
  /** 中文：在用户点击启动的同步调用栈中预先申请底层音频流。 */
  prepare?: (
    /** 中文：本次采集启动时冻结的来源、设备和音频格式。 */
    config: AudioCaptureConfig
  ) => Promise<void> | void;
  /** 中文：取消尚未进入运行态的底层音频流申请并释放已获得的资源。 */
  cancelPreparation?: () => Promise<void> | void;
  start: (config: AudioCaptureConfig) => Promise<void>;
  stop: () => Promise<void>;
  onData: (listener: AudioDataListener) => void;
  offData: (listener: AudioDataListener) => void;
  /** 中文：交付采集器中已产生的尾音，保持音频来源继续运行。 */
  flushPendingAudio?: () => Promise<void> | void;
  discardPendingAudio?: () => Promise<void> | void;
};
