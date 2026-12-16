// 使用 Node 文件 IO 保存长时 PCM16，避免捕获期间在内存累积 chunk 列表。
import { appendFile, mkdir, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';

import type { ReplayEvidenceSampleStore } from 'lib/audio-core/pipeline/ReplayEvidenceSession';

const isMissingFileError = (error: unknown): boolean =>
  Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ENOENT'
  );

const encodePcm16LittleEndian = (samples: Int16Array): Uint8Array => {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let index = 0; index < samples.length; index += 1) {
    view.setInt16(index * 2, samples[index] ?? 0, true);
  }
  return bytes;
};

const decodePcm16LittleEndian = (bytes: Uint8Array): Int16Array => {
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const samples = new Int16Array(sampleCount);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  for (let index = 0; index < sampleCount; index += 1) {
    samples[index] = view.getInt16(index * 2, true);
  }
  return samples;
};

/** 基于单个临时文件的 PCM16 sample store。 */
export class NodePcm16SampleStore implements ReplayEvidenceSampleStore {
  public constructor(
    /** 当前业务片段独占的 little-endian PCM16 临时文件路径。 */
    private readonly filePath: string
  ) {}

  public async append(
    /** 按捕获顺序追加的 PCM16 采样。 */
    samples: Int16Array
  ): Promise<void> {
    if (samples.length <= 0) {
      return;
    }
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await appendFile(this.filePath, encodePcm16LittleEndian(samples));
  }

  public async readAll(): Promise<Int16Array> {
    try {
      const bytes = await readFile(this.filePath);
      return decodePcm16LittleEndian(bytes);
    } catch (error) {
      if (isMissingFileError(error)) {
        return new Int16Array();
      }
      throw error;
    }
  }

  public async reset(): Promise<void> {
    try {
      await unlink(this.filePath);
    } catch (error) {
      if (!isMissingFileError(error)) {
        throw error;
      }
    }
  }
}
