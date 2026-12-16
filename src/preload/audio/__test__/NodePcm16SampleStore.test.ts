// Node PCM16 文件 store 的顺序写入和清理契约测试。
import { mkdtemp, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { NodePcm16SampleStore } from '../NodePcm16SampleStore';

const temporaryDirectories: string[] = [];

afterEach(async () => {
  for (const directory of temporaryDirectories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

describe('NodePcm16SampleStore', () => {
  it('appends signed PCM16 samples in arrival order', async () => {
    const directory = await mkdtemp(
      path.join(os.tmpdir(), 'ai-interviewer-pcm-store-')
    );
    temporaryDirectories.push(directory);
    const store = new NodePcm16SampleStore(path.join(directory, 'segment.pcm'));

    await store.append(new Int16Array([-32_768, -1, 0]));
    await store.append(new Int16Array([1, 32_767]));

    expect(await store.readAll()).toEqual(
      new Int16Array([-32_768, -1, 0, 1, 32_767])
    );
  });

  it('returns an empty snapshot after reset', async () => {
    const directory = await mkdtemp(
      path.join(os.tmpdir(), 'ai-interviewer-pcm-store-')
    );
    temporaryDirectories.push(directory);
    const filePath = path.join(directory, 'segment.pcm');
    const store = new NodePcm16SampleStore(filePath);
    await store.append(new Int16Array([1, 2, 3]));

    await store.reset();

    expect(await store.readAll()).toEqual(new Int16Array());
    await expect(stat(filePath)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
