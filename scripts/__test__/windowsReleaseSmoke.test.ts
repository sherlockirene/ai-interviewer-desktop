// Chromium 的 profile 只能在冒烟进程退出后由构建器清理。
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Windows release native smoke ownership', () => {
  it('keeps the temporary profile alive until the child exits, then removes only that profile', async () => {
    const module = await import('../windowsReleaseSmoke').catch(() => null);
    expect(module?.runWindowsReleaseNativeSmoke).toBeTypeOf('function');
    if (!module) return;
    let directory = '';
    await module.runWindowsReleaseNativeSmoke('C:/app', 'C:/report.json', {}, async (_command, _args, env) => {
      directory = env.WINDOWS_RELEASE_SMOKE_USER_DATA ?? '';
      expect(directory).toContain('interviewer-windows-release-smoke-');
      expect(existsSync(directory)).toBe(true);
    });
    expect(directory).not.toBe('');
    expect(existsSync(directory)).toBe(false);
  });

  it('also removes its temporary profile after a child failure', async () => {
    const module = await import('../windowsReleaseSmoke').catch(() => null);
    expect(module?.runWindowsReleaseNativeSmoke).toBeTypeOf('function');
    if (!module) return;
    let directory = '';
    await expect(module.runWindowsReleaseNativeSmoke('C:/app', 'C:/report.json', {}, async (_command, _args, env) => {
      directory = env.WINDOWS_RELEASE_SMOKE_USER_DATA ?? '';
      throw new Error('child_failed');
    })).rejects.toThrow('child_failed');
    expect(directory).not.toBe('');
    expect(existsSync(directory)).toBe(false);
  });
});
