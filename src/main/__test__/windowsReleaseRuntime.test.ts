// 正式身份和包内冒烟互相隔离，不能触碰测试版或用户正式数据。
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';

const directories: string[] = [];
const metadata = { channel: 'windows-release', version: '0.2.8-rc.1', commit: 'f'.repeat(40), apiBaseUrl: 'https://api.example.com', updateBaseUrl: 'https://downloads.example.com/windows/x64', signingMode: 'unsigned-rc' };
const setup = () => {
  const directory = mkdtempSync(join(tmpdir(), 'windows-release-runtime-test-'));
  directories.push(directory);
  const app = { getPath: vi.fn(() => directory), setPath: vi.fn(), setName: vi.fn(), setAppUserModelId: vi.fn() };
  return { directory, app };
};
const load = async () => {
  const module = await import('../windowsReleaseRuntime').catch(() => null);
  expect(module?.initializeWindowsReleaseRuntime).toBeTypeOf('function');
  if (!module) throw new Error('windows_release_runtime_missing');
  return module.initializeWindowsReleaseRuntime;
};

describe('Windows formal runtime identity', () => {
  afterEach(() => { for (const path of directories.splice(0)) rmSync(path, { recursive: true, force: true }); });
  it('restores the formal App ID after generic setup without changing data paths', async () => {
    const module = await import('../windowsReleaseRuntime');
    const { app } = setup();
    app.setAppUserModelId('com.dalton-menezes.ai-interviewer');
    module.restoreWindowsReleaseAppModelId(app, metadata, 'win32', false);
    expect(app.setAppUserModelId).toHaveBeenLastCalledWith('cn.simpleloop.interviewer');
    expect(app.setPath).not.toHaveBeenCalled();
    module.restoreWindowsReleaseAppModelId(app, metadata, 'win32', true);
    expect(app.setAppUserModelId).toHaveBeenLastCalledWith('cn.simpleloop.interviewer.smoke');
  });

  it('does not restore formal identity in other platforms or channels', async () => {
    const module = await import('../windowsReleaseRuntime');
    const { app } = setup();
    module.restoreWindowsReleaseAppModelId(app, null, 'win32', false);
    module.restoreWindowsReleaseAppModelId(app, metadata, 'darwin', false);
    expect(app.setAppUserModelId).not.toHaveBeenCalled();
  });

  it('restores channel identity after readiness and before smoke checks or window creation', () => {
    const source = readFileSync(new URL('../index.ts', import.meta.url), 'utf8');
    const ready = source.indexOf('await app.whenReady()');
    const restore = source.indexOf('restoreWindowsReleaseAppModelId(', ready);
    expect(restore).toBeGreaterThan(ready);
    expect(restore).toBeLessThan(source.indexOf('await runPackagedWindowsSmoke('));
    expect(restore).toBeLessThan(source.indexOf('await makeAppSetup(MainWindow)'));
  });
  it('uses the formal identity and stable user data path', async () => {
    const initialize = await load();
    const { directory, app } = setup();
    initialize(app, metadata, 'win32', 'x64');
    expect(app.setName).toHaveBeenCalledWith('ai-interviewer');
    expect(app.setAppUserModelId).toHaveBeenCalledWith('cn.simpleloop.interviewer');
    expect(app.setPath).toHaveBeenCalledWith('userData', join(directory, 'ai-interviewer'));
  });

  it('isolates native smoke user data and preserves existing data', async () => {
    const initialize = await load();
    const { directory, app } = setup();
    writeFileSync(join(directory, 'existing-data'), 'keep');
    initialize(app, metadata, 'win32', 'x64', join(directory, 'smoke'));
    expect(app.setName).toHaveBeenCalledWith('ai-interviewer-windows-native-smoke');
    expect(app.setPath).toHaveBeenCalledWith('userData', join(directory, 'smoke'));
    expect(readFileSync(join(directory, 'existing-data'), 'utf8')).toBe('keep');
  });

  it('does not change other channels and rejects invalid formal metadata before mutation', async () => {
    const initialize = await load();
    const { app } = setup();
    expect(initialize(app, null, 'darwin', 'arm64')).toBeNull();
    expect(() => initialize(app, metadata, 'darwin', 'arm64')).toThrow();
    expect(() => initialize(app, { ...metadata, apiBaseUrl: 'http://192.168.1.10:8787' }, 'win32', 'x64')).toThrow();
    expect(app.setName).not.toHaveBeenCalled();
    expect(app.setPath).not.toHaveBeenCalled();
  });
});
