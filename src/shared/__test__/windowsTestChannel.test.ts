// 测试渠道元数据校验及默认 STT 绑定选择。
import { describe, expect, it } from 'vitest';

describe('Windows test metadata', () => {
  it('rejects unsafe metadata and returns only allowed fields', async () => {
    const module = await import('../windowsTestChannel');
    const input = {
      channel: 'windows-test', apiBaseUrl: 'https://test.example.com/api',
      commit: 'b'.repeat(40), buildNumber: '42', secret: 'never-export',
    };
    expect(module.parseWindowsTestMetadata(input)).toEqual({
      channel: input.channel, apiBaseUrl: input.apiBaseUrl,
      commit: input.commit, buildNumber: input.buildNumber,
    });
    expect(module.parseWindowsTestMetadata({ ...input, apiBaseUrl: 'http://192.168.1.10:8787' }).apiBaseUrl).toBe('http://192.168.1.10:8787');
    for (const apiBaseUrl of ['https://user:key@example.com', 'https://example.com/?key=x', 'file:///etc/passwd', 'http://example.com']) {
      expect(() => module.parseWindowsTestMetadata({ ...input, apiBaseUrl })).toThrow();
    }
  });
});
