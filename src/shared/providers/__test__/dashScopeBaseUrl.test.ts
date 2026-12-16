import { describe, expect, it } from 'vitest';

import { normalizeDashScopeNativeBaseUrl } from '../dashScopeBaseUrl';

describe('normalizeDashScopeNativeBaseUrl', () => {
  it('replaces a legacy compatible path while preserving a workspace domain', () => {
    expect(
      normalizeDashScopeNativeBaseUrl(
        'https://workspace.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/'
      )
    ).toBe('https://workspace.cn-beijing.maas.aliyuncs.com/api/v1');
  });

  it('keeps an already native DashScope path unchanged', () => {
    expect(
      normalizeDashScopeNativeBaseUrl(
        'https://dashscope.aliyuncs.com/api/v1/'
      )
    ).toBe('https://dashscope.aliyuncs.com/api/v1');
  });
});
