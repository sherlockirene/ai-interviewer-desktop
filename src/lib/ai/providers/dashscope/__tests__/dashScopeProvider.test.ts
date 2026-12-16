import { afterEach, describe, expect, it, vi } from 'vitest';

import { createDashScopeProvider } from '../dashScopeProvider';

describe('createDashScopeProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('使用默认模型创建统一 transport provider', async () => {
    const rawText = '{"status":"ok"}';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            output: { choices: [{ message: { content: rawText } }] },
            request_id: 'req-wrapper',
          }),
          { status: 200 }
        )
      )
    );

    const result = await createDashScopeProvider({
      apiKey: 'test-key',
      baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
    }).generate({ prompt: '生成结果' });

    expect(result.rawText).toBe(rawText);
    expect(result.model).toBe('qwen-vl-max');
    expect(result.provider).toEqual({
      id: 'dashscope',
      displayName: '阿里云 DashScope',
    });
  });
});
