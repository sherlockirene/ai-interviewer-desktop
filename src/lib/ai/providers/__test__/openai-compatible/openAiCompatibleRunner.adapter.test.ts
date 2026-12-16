import { describe, expect, it } from 'vitest';

import { createOpenAiCompatibleProviderAdapter } from '../../openai-compatible/openAiCompatibleRunner.adapter';

describe('openAiCompatibleRunner.adapter', () => {
  it('允许最小协议适配器，任务解析不属于适配器', () => {
    const adapter = createOpenAiCompatibleProviderAdapter({});

    expect(adapter).toEqual({});
  });

  it('保留协议级请求变换和重试策略', () => {
    const adapter = createOpenAiCompatibleProviderAdapter({
      transformMessages: messages => messages,
      transformRequestBody: body => ({ ...body, custom: true }),
      shouldRetryWithoutJsonMode: message => message.includes('json'),
    });

    expect(Object.keys(adapter).sort()).toEqual([
      'shouldRetryWithoutJsonMode',
      'transformMessages',
      'transformRequestBody',
    ]);
  });

  it('拒绝未声明的 Provider 协议字段', () => {
    expect(() =>
      createOpenAiCompatibleProviderAdapter({ extraHook: true } as never)
    ).toThrow('invalid_openai_compatible_adapter_key:extraHook');
  });
});
