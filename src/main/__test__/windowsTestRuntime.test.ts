// 测试身份必须早于日志、单实例锁和持久化服务初始化。
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

describe('Windows test runtime isolation', () => {
  it('blocks the renderer from connecting to a failed or unknown Qdrant', async () => {
    const module = await import('../windowsTestRuntime');
    const stop = vi.fn();
    await expect(module.requireWindowsTestQdrant({ start: async () => 'failed', stop })).rejects.toThrow('test_qdrant_unavailable');
    expect(stop).toHaveBeenCalledTimes(1);
    stop.mockClear();
    await module.requireWindowsTestQdrant({ start: async () => 'running', stop });
    expect(stop).not.toHaveBeenCalled();
  });
  it('isolates paths and model identity without changing a regular build', async () => {
    const module = await import('../windowsTestRuntime');
    const root = await mkdtemp(join(tmpdir(), 'test-channel-'));
    const app = { getPath: () => root, setName: vi.fn(), setPath: vi.fn(), setAppUserModelId: vi.fn() };
    const metadata = { channel: 'windows-test', apiBaseUrl: 'https://test.example.com', commit: 'a'.repeat(40), buildNumber: '1' };
    try {
      module.initializeWindowsTestRuntime(app, metadata, 'win32', 'x64');
      expect(app.setPath).toHaveBeenCalledWith('userData', join(root, 'ai-interviewer-windows-test'));
      expect(app.setPath).toHaveBeenCalledWith('sessionData', join(root, 'ai-interviewer-windows-test', 'session'));
      expect(app.setAppUserModelId).toHaveBeenCalledWith('cn.simpleloop.interviewer.windows-test');
      app.setPath.mockClear();
      module.initializeWindowsTestRuntime(app, null, 'darwin', 'arm64');
      expect(app.setPath).not.toHaveBeenCalled();
      expect(() => module.initializeWindowsTestRuntime(app, metadata, 'darwin', 'arm64')).toThrow();
    } finally { await rm(root, { recursive: true, force: true }); }
  });
});
