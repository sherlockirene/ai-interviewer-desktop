import { describe, expect, it } from 'vitest';
import { mapSttProviderError, isAbortError } from '../../errors/errorMapper';

describe('preload/stt/errors/errorMapper', () => {
  it('recognizes AbortError from a different realm without matching error messages', () => {
    expect(isAbortError({ name: 'AbortError' })).toBe(true);
    expect(isAbortError(new Error('STT start cancelled'))).toBe(false);
    expect(isAbortError(null)).toBe(false);
  });
  describe('mapSttProviderError', () => {
    it('preserves error message from Error instance', () => {
      const result = mapSttProviderError(new Error('Provider API timeout'));

      expect(result.code).toBe('retryable');
      expect(result.message).toBe('Provider API timeout');
    });

    it('preserves message from object with message property', () => {
      const result = mapSttProviderError({
        name: 'FetchError',
        message: 'Connection refused',
      });

      expect(result.code).toBe('retryable');
      expect(result.message).toBe('Connection refused');
    });

    it('preserves message for 401 errors', () => {
      const error = new Error('Invalid API key');
      (error as { status?: number }).status = 401;
      const result = mapSttProviderError(error);

      expect(result.code).toBe('provider_not_configured');
      expect(result.message).toBe('Invalid API key');
    });

    it('preserves message for 403 errors', () => {
      const error = new Error('Forbidden');
      (error as { status?: number }).status = 403;
      const result = mapSttProviderError(error);

      expect(result.code).toBe('provider_not_configured');
      expect(result.message).toBe('Forbidden');
    });

    it('preserves message for 429 rate limit', () => {
      const error = new Error('Rate limit exceeded');
      (error as { status?: number }).status = 429;
      const result = mapSttProviderError(error);

      expect(result.code).toBe('retryable');
      expect(result.message).toBe('Rate limit exceeded');
    });

    it('preserves message for 500 server errors', () => {
      const error = new Error('Internal server error');
      (error as { status?: number }).status = 500;
      const result = mapSttProviderError(error);

      expect(result.code).toBe('retryable');
      expect(result.message).toBe('Internal server error');
    });

    it('preserves message for abort errors', () => {
      const error = new DOMException('The operation was aborted', 'AbortError');
      const result = mapSttProviderError(error);

      expect(result.code).toBe('retryable');
      expect(result.reason).toBe('cancelled');
      expect(result.message).toBe('The operation was aborted');
    });

    it('uses the public timeout and network classifications used by all STT providers', () => {
      const timeoutError = Object.assign(
        new DOMException('timed out', 'AbortError'),
        /** 中文：模拟公共执行层写入的超时标记。 */
        { __aiTimeout: true }
      );

      expect(mapSttProviderError(timeoutError)).toMatchObject({
        code: 'timeout',
        reason: 'stt_timeout',
      });
      expect(mapSttProviderError(new TypeError('Failed to fetch'))).toMatchObject(
        {
          code: 'retryable',
          reason: 'network_unreachable',
        }
      );
    });

    it('passes through existing AppError as-is', () => {
      const error = {
        code: 'fatal',
        message: 'Custom fatal error',
        reason: 'some_reason',
      };
      const result = mapSttProviderError(error);

      expect(result).toBe(error);
    });
  });

  describe('isAbortError', () => {
    it('returns true for AbortError', () => {
      const error = new DOMException('Aborted', 'AbortError');
      expect(isAbortError(error)).toBe(true);
    });

    it('returns false for other errors', () => {
      expect(isAbortError(new Error('Some error'))).toBe(false);
    });
  });
});
