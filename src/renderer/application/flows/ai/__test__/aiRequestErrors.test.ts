import { describe, expect, it } from 'vitest';
import {
  createAiTimeoutError,
  isCancelledError,
  isAiTimeoutError,
} from '../aiRequestErrors';

describe('aiRequestErrors', () => {
  it('创建带公共生命周期字段的总超时错误', () => {
    const error = createAiTimeoutError('total', {
      /** 本次请求配置的总超时时间。 */
      timeoutMs: 1000,
      /** 本次请求实际经过的时间。 */
      elapsedMs: 1000,
    });

    expect(error).toMatchObject({
      code: 'timeout',
      __aiTimeout: true,
      cancelReason: 'timeout',
      timeoutPhase: 'total',
      timeoutMs: 1000,
      elapsedMs: 1000,
    });
    expect(isAiTimeoutError(error)).toBe(true);
  });

  it('根据统一取消来源识别用户取消和请求替换', () => {
    expect(
      isCancelledError({
        code: 'retryable',
        reason: 'provider_abort',
        cancelReason: 'user_interrupt',
      })
    ).toBe(true);
    expect(
      isCancelledError({
        code: 'retryable',
        reason: 'provider_abort',
        cancelReason: 'superseded',
      })
    ).toBe(true);
  });
});
