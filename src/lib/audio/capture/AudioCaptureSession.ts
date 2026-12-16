// Session orchestrator for audio capture lifecycle and fan-out.
import type {
  AudioCaptureConfig,
  AudioCaptureState,
  AudioChunk,
} from 'shared/audio/types';

import type { AudioDataListener, AudioInput } from './AudioInput';

export class AudioCaptureSession {
  private state: AudioCaptureState = 'idle';
  private readonly input: AudioInput;
  private readonly listeners = new Set<AudioDataListener>();
  private readonly defaultConfig: AudioCaptureConfig;
  private isStarted = false;

  constructor(input: AudioInput, defaultConfig: AudioCaptureConfig = {}) {
    this.input = input;
    this.defaultConfig = defaultConfig;
    this.handleData = this.handleData.bind(this);
  }

  // Exposes current lifecycle state for tests and callers.
  getState() {
    return this.state;
  }

  onData(listener: AudioDataListener) {
    this.listeners.add(listener);
  }

  offData(listener: AudioDataListener) {
    this.listeners.delete(listener);
  }

  /**
   * 预先取得底层音频流，但不进入运行态。
   *
   * macOS 原生系统音频选择器要求调用发生在用户点击的同步调用栈内，
   * 所以公共 Session 提供这个与 Provider 无关的准备阶段。
   */
  async prepare(config: AudioCaptureConfig = {}) {
    await this.input.prepare?.({ ...this.defaultConfig, ...config });
  }

  /** 中文：取消尚未启动的音频准备，不改变公共 Session 的 idle 状态。 */
  async cancelPreparation() {
    await this.input.cancelPreparation?.();
  }

  async start(config: AudioCaptureConfig = {}) {
    if (this.isStarted) {
      throw new Error('Audio capture already running');
    }

    // Mark running before start to prevent re-entrancy.
    this.isStarted = true;
    this.state = 'running';
    this.input.onData(this.handleData);

    try {
      await this.input.start({ ...this.defaultConfig, ...config });
    } catch (error) {
      this.state = 'error';
      this.isStarted = false;
      this.input.offData(this.handleData);
      throw error;
    }
  }

  async stop() {
    if (!this.isStarted) {
      this.state = 'stopped';
      return;
    }

    let stopFailed = false;
    let stopError: unknown;
    try {
      await this.input.stop();
    } catch (error) {
      // 中文：保留底层停止错误，同时继续执行公共生命周期清理。
      stopFailed = true;
      stopError = error;
    } finally {
      // 中文：无论底层停止成功或失败，都必须解绑监听器并允许下一次启动。
      this.input.offData(this.handleData);
      this.isStarted = false;
      this.state = stopFailed ? 'error' : 'stopped';
    }

    if (stopFailed) {
      throw stopError;
    }
  }

  /** 中文：在保持运行状态时交付输入源中尚未送达的尾音。 */
  async flushPendingAudio() {
    if (!this.input.flushPendingAudio)
      throw new Error('stt_audio_flush_unsupported');
    await this.input.flushPendingAudio();
  }

  async discardPendingAudio() {
    await this.input.discardPendingAudio?.();
  }

  private handleData(chunk: AudioChunk) {
    if (this.state !== 'running') {
      return;
    }

    // Fan-out audio chunks to local subscribers.
    for (const listener of this.listeners) {
      listener(chunk);
    }
  }
}
