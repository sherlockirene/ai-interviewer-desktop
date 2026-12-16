// Windows Qdrant 下载的缓存完整性和失败恢复。
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

describe('Windows Qdrant assets', () => {
  it('publishes a cache marker only after a valid executable exists', async () => {
    const module = await import('../downloadWindowsQdrant');
    const directory = await mkdtemp(join(tmpdir(), 'windows-qdrant-'));
    try {
      const download = vi.fn(async (_url: string, file: string) => { await writeFile(file, 'archive'); });
      const extract = vi.fn(async (_file: string, target: string) => { await writeFile(join(target, 'qdrant.exe'), 'MZtest-binary'); });
      await module.downloadWindowsQdrant({ directory, download, extract });
      expect(download.mock.calls[0][0]).toContain('v1.13.4/qdrant-x86_64-pc-windows-msvc.zip');
      await module.downloadWindowsQdrant({ directory, download, extract });
      expect(download).toHaveBeenCalledTimes(1);
      await writeFile(join(directory, 'qdrant.exe'), 'broken');
      await module.downloadWindowsQdrant({ directory, download, extract });
      expect(download).toHaveBeenCalledTimes(2);
      expect(await readFile(join(directory, 'qdrant.exe'), 'utf8')).toBe('MZtest-binary');
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it('does not publish a failed download as an installed version', async () => {
    const module = await import('../downloadWindowsQdrant');
    const directory = await mkdtemp(join(tmpdir(), 'windows-qdrant-fail-'));
    try {
      await expect(module.downloadWindowsQdrant({ directory,
        download: async () => { throw new Error('offline'); }, extract: async () => {},
      })).rejects.toThrow('offline');
      await expect(readFile(join(directory, '.windows-version.json'))).rejects.toThrow();
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
