// Preload-side system/device audio capture implementation.

import type {
  AudioCaptureConfig,
  AudioChunk,
  AudioFormat,
} from 'shared/audio/types';

import type {
  AudioDataListener,
  AudioInput,
} from '../../lib/audio/capture/AudioInput';
import {
  getDeviceAudioStream,
  getSystemAudioStream,
} from './audioStreamSources';
import { PcmChunkBuffer } from './pcmChunkBuffer';
import {
  WORKLET_MODULE_SOURCE,
  WORKLET_PROCESSOR_NAME,
} from './worklets/pcm16ProcessorSource';

const DEFAULT_CHUNK_SIZE = 4096;

type CaptureMode = 'system' | 'device';

/** 中文：尚未进入 AudioContext 运行态的底层音频流准备句柄。 */
type PendingAudioPreparation = {
  /** 中文：该句柄申请的中性采集模式。 */
  mode: CaptureMode;
  /** 中文：用于阻止 stop 之后迟到的流重新进入新会话。 */
  generation: number;
  /** 中文：底层 MediaStream 请求及其最终结果。 */
  promise: Promise<MediaStream>;
  /** 中文：立即结束等待方，并让迟到的 MediaStream 释放轨道。 */
  cancel: () => void;
};

const createCaptureAbortError = (): Error => {
  const error = new Error('Audio capture preparation cancelled');
  error.name = 'AbortError';
  return error;
};

const stopMediaStream = (stream: MediaStream | null): void => {
  for (const track of stream?.getTracks() ?? []) {
    track.stop();
  }
};

type WorkletChunkMessage =
  | {
      type: 'chunk';
      pcm16: ArrayBuffer;
      channels: number;
      frames: number;
      epoch?: number;
    }
  | {
      type: 'flush_ack';
      requestId: number;
    }
  | {
      type: 'discard_ack';
      epoch?: number;
    };

export class SystemAudioInput implements AudioInput {
  private listeners = new Set<AudioDataListener>();
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private gainNode: GainNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private currentSource: 'system' | 'device' = 'system';
  private emitChunkFrames = DEFAULT_CHUNK_SIZE;
  private readonly pcmBuffer = new PcmChunkBuffer(() => this.emitChunkFrames);
  private minAcceptedWorkletEpoch = 0;
  private pendingFlushAckResolve: (() => void) | null = null;
  private flushRequestId = 0;
  private pendingFlushPromise: Promise<boolean> | null = null;
  private pendingDiscardAckResolve: (() => void) | null = null;
  /** 中文：当前尚未交给 AudioContext 的音频流准备状态。 */
  private pendingPreparation: PendingAudioPreparation | null = null;
  /** 中文：区分已取消的旧采集请求，阻止其迟到结果污染新会话。 */
  private captureGeneration = 0;
  /** 中文：已预准备但尚未正式启动的音频来源模式。 */
  private preparedMode: CaptureMode | null = null;

  onData(listener: AudioDataListener) {
    this.listeners.add(listener);
  }

  offData(listener: AudioDataListener) {
    this.listeners.delete(listener);
  }

  /**
   * 预先取得底层 MediaStream，但不创建 AudioContext。
   *
   * 该方法必须在用户点击启动的同步调用栈中调用；Provider 尚未打开时，
   * 也可以由上层先取消这次准备而不进入运行态。
   */
  prepare(config: AudioCaptureConfig): Promise<void> {
    const mode: CaptureMode = config.mode ?? 'system';
    if (
      this.audioContext ||
      this.sourceNode ||
      this.processor ||
      this.workletNode
    ) {
      return Promise.reject(new Error('Audio capture already running'));
    }

    if (this.mediaStream || this.pendingPreparation) {
      if (this.preparedMode !== mode) {
        return Promise.reject(
          new Error('Audio capture preparation mode cannot change')
        );
      }
      return (
        this.pendingPreparation?.promise.then(() => undefined) ??
        Promise.resolve()
      );
    }

    this.preparedMode = mode;
    const generation = this.captureGeneration;
    // 中文：在进入任何 await 前调用底层采集请求，保留 macOS 用户手势上下文。
    const streamPromise =
      mode === 'system'
        ? getSystemAudioStream()
        : getDeviceAudioStream(config.deviceId);
    let settled = false;
    let cancel: () => void = () => undefined;
    const promise = new Promise<MediaStream>((resolve, reject) => {
      cancel = () => {
        if (settled) {
          return;
        }
        settled = true;
        reject(createCaptureAbortError());
      };

      void streamPromise.then(
        stream => {
          if (settled || generation !== this.captureGeneration) {
            stopMediaStream(stream);
            if (!settled) {
              settled = true;
              reject(createCaptureAbortError());
            }
            return;
          }
          settled = true;
          this.mediaStream = stream;
          resolve(stream);
        },
        error => {
          if (settled) {
            return;
          }
          settled = true;
          reject(error);
        }
      );
    });
    const preparation: PendingAudioPreparation = {
      mode,
      generation,
      promise,
      cancel,
    };
    this.pendingPreparation = preparation;
    // 中文：消费失败以外的迟到拒绝，不能形成未处理 Promise 拒绝。
    void promise.catch(() => {
      if (this.pendingPreparation === preparation) {
        this.pendingPreparation = null;
        this.preparedMode = null;
      }
    });
    return promise.then(() => undefined);
  }

  /** 中文：取消未进入运行态的音频准备，并释放已经返回的底层轨道。 */
  cancelPreparation(): void {
    if (
      this.audioContext ||
      this.sourceNode ||
      this.processor ||
      this.workletNode
    ) {
      return;
    }
    this.captureGeneration += 1;
    this.pendingPreparation?.cancel();
    this.pendingPreparation = null;
    this.preparedMode = null;
    stopMediaStream(this.mediaStream);
    this.mediaStream = null;
  }

  async start(config: AudioCaptureConfig) {
    const mode = config.mode ?? 'system';
    const generation = this.captureGeneration;
    this.currentSource = mode;
    this.emitChunkFrames = Math.max(
      128,
      Math.floor(config.chunkSize ?? DEFAULT_CHUNK_SIZE)
    );
    this.minAcceptedWorkletEpoch = 0;
    this.resetPendingPcm();

    // 中文：无论是否由上层预启动，都通过同一准备入口取得并复用 MediaStream。
    await this.prepare(config);
    if (generation !== this.captureGeneration) {
      throw createCaptureAbortError();
    }
    if (!this.mediaStream) {
      throw new Error('Audio capture preparation returned no MediaStream');
    }
    this.pendingPreparation = null;
    this.preparedMode = null;

    // Use an AudioContext pipeline to convert to PCM16 chunks.
    const audioContext = new AudioContext({
      sampleRate: config.sampleRate,
    });

    const sourceNode = audioContext.createMediaStreamSource(this.mediaStream);
    const gainNode = audioContext.createGain();

    gainNode.gain.value = 0;

    const workletReady = Boolean(audioContext.audioWorklet?.addModule);
    if (workletReady) {
      const workletModuleUrl = URL.createObjectURL(
        new Blob([WORKLET_MODULE_SOURCE], {
          type: 'application/javascript',
        })
      );
      try {
        await audioContext.audioWorklet.addModule(workletModuleUrl);
        const workletNode = new AudioWorkletNode(
          audioContext,
          WORKLET_PROCESSOR_NAME,
          {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [sourceNode.channelCount],
            processorOptions: {
              aggregateFrames: this.emitChunkFrames,
            },
          }
        );

        workletNode.port.onmessage = event => {
          if (this.workletNode !== workletNode) {
            return;
          }
          const payload = event.data as WorkletChunkMessage;
          if (!payload) {
            return;
          }
          if (payload.type === 'flush_ack') {
            if (payload.requestId !== this.flushRequestId) return;
            const resolve = this.pendingFlushAckResolve;
            this.pendingFlushAckResolve = null;
            resolve?.();
            return;
          }
          if (payload.type === 'discard_ack') {
            const ackEpoch = Number.isFinite(payload.epoch)
              ? Math.max(0, Math.floor(payload.epoch ?? 0))
              : this.minAcceptedWorkletEpoch;
            this.minAcceptedWorkletEpoch = Math.max(
              this.minAcceptedWorkletEpoch,
              ackEpoch
            );
            const resolve = this.pendingDiscardAckResolve;
            this.pendingDiscardAckResolve = null;
            resolve?.();
            return;
          }
          if (payload.type !== 'chunk') {
            return;
          }
          const chunkEpoch = Number.isFinite(payload.epoch)
            ? Math.max(0, Math.floor(payload.epoch ?? 0))
            : 0;
          if (chunkEpoch < this.minAcceptedWorkletEpoch) {
            return;
          }
          const format: AudioFormat = {
            sampleRate: audioContext.sampleRate,
            channels: payload.channels,
            bitDepth: 16,
          };
          this.enqueuePcmChunk(
            new Int16Array(payload.pcm16),
            format,
            payload.frames
          );
        };

        sourceNode.connect(workletNode);
        workletNode.connect(gainNode);
        gainNode.connect(audioContext.destination);

        this.audioContext = audioContext;
        this.workletNode = workletNode;
        this.gainNode = gainNode;
        this.sourceNode = sourceNode;
        return;
      } catch {
        // Fallback to ScriptProcessor when AudioWorklet module load fails.
      } finally {
        URL.revokeObjectURL(workletModuleUrl);
      }
    }

    const processor = audioContext.createScriptProcessor(
      config.chunkSize ?? DEFAULT_CHUNK_SIZE,
      sourceNode.channelCount,
      sourceNode.channelCount
    );

    processor.onaudioprocess = event => {
      if (this.processor !== processor || this.audioContext !== audioContext) {
        return;
      }
      const inputBuffer = event.inputBuffer;
      const channels = inputBuffer.numberOfChannels;
      const frameCount = inputBuffer.length;
      const interleaved = new Int16Array(frameCount * channels);

      // Interleave channels into a single PCM16 buffer.
      for (let frame = 0; frame < frameCount; frame += 1) {
        for (let channel = 0; channel < channels; channel += 1) {
          const sample = inputBuffer.getChannelData(channel)[frame];
          const clamped = Math.max(-1, Math.min(1, sample));
          const intSample = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
          interleaved[frame * channels + channel] = intSample;
        }
      }

      const format: AudioFormat = {
        sampleRate: audioContext.sampleRate,
        channels,
        bitDepth: 16,
      };

      const chunk: AudioChunk = {
        format,
        data: interleaved,
        timestamp: Date.now(),
        source: this.currentSource,
      };
      this.enqueuePcmChunk(chunk.data, format, frameCount);
    };

    sourceNode.connect(processor);
    processor.connect(gainNode);
    gainNode.connect(audioContext.destination);

    this.audioContext = audioContext;
    this.processor = processor;
    this.gainNode = gainNode;
    this.sourceNode = sourceNode;
  }

  async stop() {
    this.captureGeneration += 1;
    this.pendingPreparation?.cancel();
    this.pendingPreparation = null;
    this.preparedMode = null;
    await this.flushWorkletPendingPcm();
    this.flushPendingPcm();

    // Disconnect nodes to stop processing.
    this.processor?.disconnect();
    if (this.workletNode?.port) {
      this.workletNode.port.onmessage = null;
    }
    this.workletNode?.disconnect();
    this.gainNode?.disconnect();
    this.sourceNode?.disconnect();

    if (this.audioContext) {
      await this.audioContext.close();
    }

    stopMediaStream(this.mediaStream);

    this.mediaStream = null;
    this.audioContext = null;
    this.processor = null;
    this.workletNode = null;
    this.gainNode = null;
    this.sourceNode = null;
    this.minAcceptedWorkletEpoch = 0;
    this.resetPendingPcm();
  }

  /** 中文：交付已采集尾音，同时保持底层音频流继续运行。 */
  async flushPendingAudio() {
    if (!(await this.flushWorkletPendingPcm(1000))) {
      throw new Error('stt_audio_flush_timeout');
    }
    this.flushPendingPcm();
  }

  async discardPendingAudio() {
    await this.discardWorkletPendingPcm();
    this.resetPendingPcm();
  }

  private async flushWorkletPendingPcm(
    /** 中文：等待 Worklet 确认的最长时间，单位毫秒。 */ timeoutMs = 40
  ): Promise<boolean> {
    if (!this.workletNode) {
      return true;
    }
    if (this.pendingFlushPromise) return this.pendingFlushPromise;
    const requestId = ++this.flushRequestId;
    const pending = new Promise<boolean>(resolve => {
      let settled = false;
      const complete = (acknowledged: boolean) => {
        if (settled) {
          return;
        }
        settled = true;
        if (this.pendingFlushAckResolve === acknowledge) {
          this.pendingFlushAckResolve = null;
        }
        resolve(acknowledged);
      };
      const acknowledge = () => complete(true);
      this.pendingFlushAckResolve = acknowledge;
      setTimeout(() => complete(false), timeoutMs);
      this.workletNode?.port.postMessage({ type: 'flush', requestId });
    });
    this.pendingFlushPromise = pending;
    try {
      return await pending;
    } finally {
      if (this.pendingFlushPromise === pending) this.pendingFlushPromise = null;
    }
  }

  private async discardWorkletPendingPcm() {
    if (!this.workletNode) {
      return;
    }
    // Move local acceptance fence immediately so stale pre-discard chunks are dropped
    // even when discard_ack is delayed or missing.
    this.minAcceptedWorkletEpoch += 1;
    await new Promise<void>(resolve => {
      let settled = false;
      const complete = () => {
        if (settled) {
          return;
        }
        settled = true;
        if (this.pendingDiscardAckResolve === complete) {
          this.pendingDiscardAckResolve = null;
        }
        resolve();
      };
      this.pendingDiscardAckResolve = complete;
      this.workletNode?.port.postMessage({ type: 'discard' });
      setTimeout(complete, 40);
    });
  }

  private enqueuePcmChunk(
    data: Int16Array,
    format: AudioFormat,
    frameCountHint?: number
  ) {
    const chunks = this.pcmBuffer.push(data, format, frameCountHint);
    for (const chunk of chunks) {
      this.emitChunkToListeners(chunk.data, chunk.format);
    }
  }

  private flushPendingPcm() {
    const chunks = this.pcmBuffer.flush();
    for (const chunk of chunks) {
      this.emitChunkToListeners(chunk.data, chunk.format);
    }
  }

  private emitChunkToListeners(data: Int16Array, format: AudioFormat) {
    const payload: AudioChunk = {
      format,
      data,
      timestamp: Date.now(),
      source: this.currentSource,
    };
    for (const listener of this.listeners) {
      listener(payload);
    }
  }

  private resetPendingPcm() {
    this.pcmBuffer.reset();
  }
}
