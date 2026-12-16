// Windows --dir 不自动生成 app-update.yml，独立钩子必须写入同一 Windows feed。
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';

describe('Windows packaged update configuration', () => {
  it('writes the Windows resources path and preserves publisher signature verification', async () => {
    const module = await import('../embedWindowsUpdateConfig').catch(() => null);
    expect(module?.embedWindowsUpdateConfig).toBeTypeOf('function');
    if (!module) return;
    const directory = await mkdtemp(join(tmpdir(), 'windows-update-config-test-'));
    try {
      await module.embedWindowsUpdateConfig(directory, { updateBaseUrl: 'https://downloads.example.com/windows/x64', publisherName: 'Example Company', provider: 'generic' });
      const config = parse(await readFile(join(directory, 'resources/app-update.yml'), 'utf8'));
      expect(config).toEqual({ provider: 'generic', channel: 'latest', url: 'https://downloads.example.com/windows/x64', updaterCacheDirName: 'ai-interviewer-windows-x64-updater', publisherName: ['Example Company'] });
      expect(await readdir(directory)).toEqual(['resources']);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it('embeds the official GitHub Release provider without credentials', async () => {
    const module = await import('../embedWindowsUpdateConfig');
    const directory = await mkdtemp(join(tmpdir(), 'windows-update-github-test-'));
    try {
      await module.embedWindowsUpdateConfig(directory, {
        updateBaseUrl: 'https://oss.example.com/releases/windows/x64',
        provider: 'github',
      });
      const config = parse(await readFile(join(directory, 'resources/app-update.yml'), 'utf8'));
      expect(config).toEqual({
        provider: 'github',
        owner: 'sherlockirene',
        repo: 'ai-interviewer-desktop',
        releaseType: 'release',
        channel: 'latest',
        updaterCacheDirName: 'ai-interviewer-windows-x64-updater',
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
