// 官方上下文超限与其他参数错误必须区分，避免误导用户或隐式重试。
import { describe, expect, it } from 'vitest';
import { createDashScopeApiError } from '../dashscope/dashScopeShared';
import { mapAliyunError } from '../providerErrorMapper';

describe('阿里云上下文超限', () => {
  it('只将明确的输入长度超限映射为安全原因', () => {
    const error = createDashScopeApiError(400, JSON.stringify({ code: 'InvalidParameter', message: 'Range of input length should be [1, 32768]' }));
    expect(mapAliyunError(error)).toMatchObject({ code: 'retryable', reason: 'provider_context_limit' });
  });
  it('输出参数错误不误认为输入上下文超限', () => {
    const error = createDashScopeApiError(400, JSON.stringify({ code: 'InvalidParameter', message: 'Range of max_tokens should be [1, 8192]' }));
    expect(mapAliyunError(error).reason).not.toBe('provider_context_limit');
  });
});
