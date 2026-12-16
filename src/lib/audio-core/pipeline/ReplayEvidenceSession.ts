// 通过可插拔 sample store 顺序接收长时 PCM，并在业务边界统一 finalize。

import type {
  ReplayEvidenceProcessInput,
  ReplayEvidenceProcessResult,
} from './ReplayEvidenceProcessor';

/** 复盘 PCM 的外部存储端口；实现可以落内存、临时文件或原生文件。 */
export type ReplayEvidenceSampleStore = {
  /** 按到达顺序追加一段 PCM；实现必须自行持有传入副本。 */
  append: (
    /** 当前追加的 PCM16 采样。 */
    samples: Int16Array
  ) => Promise<void>;
  /** 在 finalize 时读取当前业务片段的完整 PCM。 */
  readAll: () => Promise<Int16Array>;
  /** 清空当前业务片段，为下一段复用同一 store。 */
  reset: () => Promise<void>;
};

/** 创建增量复盘 session 所需的底层依赖。 */
export type ReplayEvidenceSessionOptions = {
  /** 外部 PCM store；Engine 本身不得保留 chunk 列表。 */
  store: ReplayEvidenceSampleStore;
  /** 当前 replay profile 的完整证据处理函数。 */
  process: (
    /** finalize 后得到的完整 PCM 与可选 fallback 统计。 */
    input: ReplayEvidenceProcessInput
  ) => Promise<ReplayEvidenceProcessResult>;
};

/**
 * 创建可复用的增量复盘音频 session。
 * @param options 外部 sample store 和统一处理函数。
 */
export const createReplayEvidenceSession = (
  options: ReplayEvidenceSessionOptions
) => {
  let appendQueue = Promise.resolve();
  let finalizePromise: Promise<ReplayEvidenceProcessResult> | null = null;

  return {
    /**
     * 将 PCM 复制后排入外部 store，避免采集方复用原始 ArrayBuffer。
     * @param samples 当前捕获到的 PCM16 chunk。
     */
    appendChunk: (samples: Int16Array): void => {
      if (finalizePromise) {
        throw new Error('replay evidence session 已进入 finalize');
      }
      const copied = new Int16Array(samples);
      appendQueue = appendQueue.then(() => options.store.append(copied));
    },
    /**
     * 等待所有 append 完成，并且只执行一次完整证据处理。
     * @param input raw fallback 使用的可选能量统计。
     */
    finalize: (
      input: Pick<ReplayEvidenceProcessInput, 'fallbackStats'> = {}
    ): Promise<ReplayEvidenceProcessResult> => {
      if (!finalizePromise) {
        finalizePromise = (async () => {
          await appendQueue;
          const samples = await options.store.readAll();
          return options.process({
            samples,
            fallbackStats: input.fallbackStats,
          });
        })();
      }
      return finalizePromise;
    },
    /** 等待当前写入完成，清空 store 并恢复为可追加状态。 */
    reset: async (): Promise<void> => {
      await appendQueue;
      if (finalizePromise) {
        await finalizePromise;
      }
      await options.store.reset();
      appendQueue = Promise.resolve();
      finalizePromise = null;
    },
  };
};

export type ReplayEvidenceSession = ReturnType<
  typeof createReplayEvidenceSession
>;
