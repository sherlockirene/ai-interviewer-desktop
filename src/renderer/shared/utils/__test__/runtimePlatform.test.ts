// 浏览器验收环境没有 Node 全局变量，平台选择仍应可用。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getRendererPlatform } from '../runtimePlatform';

afterEach(() => vi.unstubAllGlobals());

describe('getRendererPlatform', () => {
  it('优先使用正式 preload 暴露的平台', () => {
    vi.stubGlobal('window', { App: { runtime: { platform: 'win32' } } });
    expect(getRendererPlatform()).toBe('win32');
  });

  it.each([['MacIntel', 'darwin'], ['Win32', 'win32']])(
    '没有 process 和 preload 时从浏览器 %s 获取平台',
    (platform, expected) => {
      vi.stubGlobal('window', {});
      vi.stubGlobal('navigator', { platform });
      let actual: string;
      vi.stubGlobal('process', undefined);
      try {
        actual = getRendererPlatform();
      } finally {
        vi.unstubAllGlobals();
      }
      expect(actual!).toBe(expected);
    }
  );
});
