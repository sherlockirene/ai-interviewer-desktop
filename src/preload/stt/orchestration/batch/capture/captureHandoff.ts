// 中文：在句窗收尾期间暂存新音频，旧缓冲切换完成后按原顺序交付。
import type { AudioChunk } from 'shared/audio/types';

/** 中文：采集与句窗边界之间的交接，避免新音频写入将被清理的旧轮。 */
export const createCaptureHandoff = (
  /** 中文：向正常采集处理链交付一个音频片段。 */
  deliver: (chunk: AudioChunk) => void
) => {
  let pending: AudioChunk[] | null = null;
  return {
    /** 中文：边界建立时暂存后续片段；其余时间直接交付。 */
    accept: (chunk: AudioChunk): void => {
      if (pending) {
        pending.push({ ...chunk, data: chunk.data.slice() });
        return;
      }
      deliver(chunk);
    },
    /** 中文：开始交接，并返回只执行一次的恢复函数。 */
    begin: (): (() => void) => {
      if (pending) throw new Error('stt_capture_handoff_in_progress');
      const buffered: AudioChunk[] = [];
      pending = buffered;
      return () => {
        if (pending !== buffered) return;
        pending = null;
        for (const chunk of buffered) deliver(chunk);
      };
    },
  };
};
