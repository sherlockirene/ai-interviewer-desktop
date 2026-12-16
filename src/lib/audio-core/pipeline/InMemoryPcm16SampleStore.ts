// 用于短时伴随录音的内存 PCM16 sample store；接口与文件型证据存储一致。

import type { ReplayEvidenceSampleStore } from './ReplayEvidenceSession';

/** 轻量内存 PCM 存储；只承担 sample store，不负责 VAD 或 WAV 编码。 */
export class InMemoryPcm16SampleStore implements ReplayEvidenceSampleStore {
  private chunks: Int16Array[] = [];

  public async append(
    /** 按采集顺序追加的 PCM16 采样；存储自身复制输入。 */
    samples: Int16Array
  ): Promise<void> {
    this.chunks.push(new Int16Array(samples));
  }

  public async readAll(): Promise<Int16Array> {
    const totalLength = this.chunks.reduce(
      (total, chunk) => total + chunk.length,
      0
    );
    const samples = new Int16Array(totalLength);
    let offset = 0;
    for (const chunk of this.chunks) {
      samples.set(chunk, offset);
      offset += chunk.length;
    }
    return samples;
  }

  public async reset(): Promise<void> {
    this.chunks = [];
  }
}
