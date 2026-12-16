import { describe, it, expect } from 'vitest';
import { toProductStatus } from '../ErrorPolicy';
import type { AiError } from '../contracts';

describe('ErrorPolicy functions', () => {
  describe('toProductStatus', () => {
    it('should map timeout to ai_timeout', () => {
      const error: AiError = { type: 'timeout' };
      expect(toProductStatus(error)).toBe('ai_timeout');
    });

    it('should map network to retryable_error', () => {
      const error: AiError = { type: 'network' };
      expect(toProductStatus(error)).toBe('retryable_error');
    });

    it('should map cancelled to idle', () => {
      const error: AiError = { type: 'cancelled' };
      expect(toProductStatus(error)).toBe('idle');
    });

    it('should map provider to provider_error', () => {
      const error: AiError = { type: 'provider' };
      expect(toProductStatus(error)).toBe('provider_error');
    });

    it('should map validation to provider_error', () => {
      const error: AiError = { type: 'validation' };
      expect(toProductStatus(error)).toBe('provider_error');
    });

    it('should map unknown error types to unknown_error', () => {
      const error: AiError = { type: 'unknown' as any };
      expect(toProductStatus(error)).toBe('unknown_error');
    });
  });
});
