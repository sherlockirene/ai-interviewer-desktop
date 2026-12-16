import { describe, expect, it } from 'vitest';

import { resolveSttProviderDisplayName } from '../sttProviderDisplayName';

describe('resolveSttProviderDisplayName', () => {
  it('优先使用设置页本地化名称', () => {
    expect(
      resolveSttProviderDisplayName('aliyun-stt-mock', {
        sttProviders: {
          'aliyun-stt-mock': 'DashScope Mock（开发测试）',
        },
      })
    ).toBe('DashScope Mock（开发测试）');
  });

  it('缺少本地化名称时使用统一能力目录名称', () => {
    expect(
      resolveSttProviderDisplayName('aliyun-stt-mock', {
        sttProviders: {},
      })
    ).toBe('DashScope STT Mock');
  });

  it('未知 Provider 仍返回稳定非空标识', () => {
    expect(
      resolveSttProviderDisplayName('unknown-stt' as never, {
        sttProviders: {},
      })
    ).toBe('unknown-stt');
  });
});
