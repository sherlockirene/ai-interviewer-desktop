import type { AudioCaptureConfig, AudioChunk } from 'shared/audio/types';

/** 中文：统一 STT 音频输入端口；麦克风和保存音频都通过同一组生命周期方法供给片段。 */
export type SttAudioInputPort = {
  /** 中文：订阅当前输入源产生的 PCM 音频片段。 */
  onData: (listener: (chunk: AudioChunk) => void) => void;
  /** 中文：解除当前输入源的音频片段订阅。 */
  offData: (listener: (chunk: AudioChunk) => void) => void;
  /** 中文：在用户点击启动的同步调用栈中预先申请底层音频流。 */
  prepare?: (
    /** 中文：本次 STT 会话冻结的来源、设备和音频格式。 */
    config: AudioCaptureConfig
  ) => Promise<void> | void;
  /** 中文：取消尚未进入运行态的底层音频流申请。 */
  cancelPreparation?: () => Promise<void> | void;
  /** 中文：按冻结配置启动麦克风、文件或其他音频输入源。 */
  start: (config: AudioCaptureConfig) => Promise<void>;
  /** 中文：停止输入源并阻止新的音频片段进入 Provider。 */
  stop: () => Promise<void>;
  /** 中文：交付尚未送达的尾部音频，同时保持采集会话运行。 */
  flushPendingAudio?: () => Promise<void> | void;
  /** 中文：丢弃尚未交付的尾部音频；没有待处理音频时可以不实现。 */
  discardPendingAudio?: () => Promise<void> | void;
};
