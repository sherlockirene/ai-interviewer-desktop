import { decodeSnapshotPcm16 } from 'lib/audio-core/vad/postprocess/decodeSnapshotPcm16';
import type { SttAudioInputPort } from 'preload/ai/request/stt/sttAudioInputPort';
import type { AudioChunk } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';

/** 中文：保存音频输入源读取完整音频和生成片段时间戳所需的依赖。 */
export type SttStoredAudioInputPortOptions = {
  /** 中文：读取已经关闭的音频；取消信号必须传给底层文件读取。 */
  readAudio: (signal: AbortSignal) => Promise<SttAudioInput>;
  /** 中文：生成输入片段时间戳，默认使用当前时间。 */
  now?: () => number;
};

const createAbortError = (): Error =>
  new DOMException('STT audio input stopped', 'AbortError');

/**
 * 创建保存音频的统一 STT 输入端口。
 *
 * 输入源只负责读取、解码和分块，不选择 Provider，也不决定使用
 * Operation 还是 Session；后者由公共 STT 执行链根据冻结 Route 决定。
 */
export const createSttStoredAudioInputPort = (
  /** 中文：保存音频输入源的读取和时间依赖。 */
  options: SttStoredAudioInputPortOptions
): SttAudioInputPort => {
  const listeners = new Set<(chunk: AudioChunk) => void>();
  const now = options.now ?? (() => Date.now());
  let active = false;
  let generation = 0;
  let startPromise: Promise<void> | null = null;
  let abortController: AbortController | null = null;

  const emit = (chunk: AudioChunk): void => {
    for (const listener of [...listeners]) {
      listener(chunk);
    }
  };

  return {
    onData: listener => {
      listeners.add(listener);
    },
    offData: listener => {
      listeners.delete(listener);
    },
    start: config => {
      if (active || startPromise) {
        return Promise.reject(new Error('STT audio input already running'));
      }
      active = true;
      const currentGeneration = ++generation;
      const controller = new AbortController();
      abortController = controller;
      const run = (async () => {
        try {
          const input = await options.readAudio(controller.signal);
          if (
            !active ||
            generation !== currentGeneration ||
            controller.signal.aborted
          ) {
            return;
          }
          const pcm = decodeSnapshotPcm16(input);
          const channels = Math.max(1, Math.floor(input.format.channels));
          const framesPerChunk = Math.max(
            1,
            Math.floor(config.chunkSize ?? 4096)
          );
          const samplesPerChunk = framesPerChunk * channels;
          for (
            let offset = 0;
            offset < pcm.length && active && !controller.signal.aborted;
            offset += samplesPerChunk
          ) {
            const data = pcm.slice(offset, offset + samplesPerChunk);
            if (data.length === 0) {
              break;
            }
            emit({
              /** 中文：保存音频沿用文件中声明的 PCM 格式。 */
              format: input.format,
              /** 中文：每次只交付一个有限大小的 PCM 片段，复用实时 Session 的发送队列。 */
              data,
              /** 中文：输入源时间戳用于公共事件和调试关联。 */
              timestamp: now(),
              /** 中文：绑定面试录音按设备音频来源交给 Provider。 */
              source: input.source,
            });
          }
        } catch (error) {
          if (!controller.signal.aborted) {
            throw error;
          }
        }
      })();
      const settled = run.finally(() => {
        if (startPromise === settled) {
          startPromise = null;
        }
        if (abortController === controller) {
          abortController = null;
        }
      });
      startPromise = settled;
      return settled;
    },
    stop: async () => {
      active = false;
      generation += 1;
      abortController?.abort(createAbortError());
      abortController = null;
      // 中文：不等待不响应取消的文件读取；其迟到结果会被 generation/active 双重丢弃。
    },
  };
};
