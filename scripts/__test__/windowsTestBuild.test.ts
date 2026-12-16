// Windows 测试渠道的构建隔离契约。
import { describe, expect, it } from 'vitest';

describe('Windows test build', () => {
  it('keeps named local build outputs isolated from the default installer directory', async () => {
    const module = await import('../windowsTestBuild');
    expect(module.resolveWindowsTestOutputDirectory({})).toBe('dist/windows-test');
    expect(
      module.resolveWindowsTestOutputDirectory({
        WINDOWS_TEST_OUTPUT_NAME: 'windows-titlebar-40ffabbe',
      })
    ).toBe('dist/windows-titlebar-40ffabbe');
    expect(() =>
      module.resolveWindowsTestOutputDirectory({
        WINDOWS_TEST_OUTPUT_NAME: '..\\windows-test',
      })
    ).toThrow();
  });

  it('requires an explicit backend and build identity', async () => {
    const module = await import('../windowsTestBuild');
    expect(() => module.resolveWindowsTestBuild({})).toThrow();
    expect(() => module.resolveWindowsTestBuild({
      WINDOWS_TEST_API_BASE_URL: 'https://user:secret@example.com',
      GITHUB_SHA: 'a'.repeat(40), GITHUB_RUN_NUMBER: '12',
    })).toThrow();
    expect(module.resolveWindowsTestBuild({
      WINDOWS_TEST_API_BASE_URL: 'https://test.example.com/api',
      GITHUB_SHA: 'a'.repeat(40), GITHUB_RUN_NUMBER: '12',
    })).toEqual({
      channel: 'windows-test', apiBaseUrl: 'https://test.example.com/api',
      commit: 'a'.repeat(40), buildNumber: '12',
    });
    const environment = module.createWindowsTestBuildEnvironment({
      WINDOWS_TEST_API_BASE_URL: 'https://test.example.com/api',
      GITHUB_SHA: 'a'.repeat(40), GITHUB_RUN_NUMBER: '12',
      ELECTRON_UPDATE_BASE_URL: 'https://formal-updates.example.com',
      API_BASE_URL: 'https://formal-api.example.com', VITE_QDRANT_URL: 'http://localhost:6333',
    });
    expect(environment.API_BASE_URL).toBe('https://test.example.com/api');
    expect(environment.VITE_QDRANT_URL).toBe('http://127.0.0.1:16333');
    expect(environment.ELECTRON_UPDATE_BASE_URL).toBe('');
    expect(environment.BUILD_CHANNEL).toBe('windows-test');
  });

  it('creates a separate per-user installer without Mac hooks or update feed', async () => {
    const module = await import('../../electron-builder.windows-test');
    const config = module.default;
    expect(config.extends).toBeNull();
    expect(config.appId).toBe('cn.simpleloop.interviewer.windows-test');
    expect(config.nsis?.perMachine).toBe(false);
    expect(config.nsis?.oneClick).toBe(true);
    expect(config.publish).toBeNull();
    // 中文：独立运行库门禁不是继承Mac更新/签名钩子。
    expect(config.afterPack).toBeTypeOf('function');
    expect(config.afterSign).toBeUndefined();
    expect(config.win?.icon).toContain('build/icons/icon.ico');
    expect(config.win?.signAndEditExecutable).toBe(true);
    expect(config.win?.extraResources).toContainEqual({
      from: 'src/resources/build/icons/icon.ico',
      to: 'windows-titlebar-icon.ico',
    });
    const resources = JSON.stringify(config.extraResources);
    expect(resources).toContain('qdrant.exe');
    expect(resources).not.toContain('mac-speech');
  });
});
