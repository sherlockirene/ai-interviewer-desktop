import { describe, expect, it } from 'vitest';
import {
  isNetworkError,
  createResultFromRawText,
  hasExtractedData,
  hasMeaningfulExtractionResult,
} from '../interviewContextExtractionErrorDetection';

describe('isNetworkError', () => {
  it('returns true for network code', () => {
    expect(isNetworkError(Object.assign(new Error('fail'), { code: 'network' }))).toBe(true);
  });
  it('returns true for timeout code', () => {
    expect(isNetworkError(Object.assign(new Error('timeout'), { code: 'timeout' }))).toBe(true);
  });
  it('returns true when timeout lifecycle metadata survives a transport remap', () => {
    expect(
      isNetworkError(
        Object.assign(new Error('provider transport'), {
          code: 'provider_transport',
          cancelReason: 'timeout',
          timeoutPhase: 'total',
        })
      )
    ).toBe(true);
  });
  it('returns true for retryable code', () => {
    expect(isNetworkError(Object.assign(new Error('retry'), { code: 'retryable' }))).toBe(true);
  });
  it('does not classify a cancelled retryable error as a network error', () => {
    expect(
      isNetworkError(
        Object.assign(new Error('cancelled'), {
          code: 'retryable',
          reason: 'cancelled',
        })
      )
    ).toBe(false);
  });
  it('returns false for non-network errors', () => {
    expect(isNetworkError(new Error('something else'))).toBe(false);
  });
  it('returns false for non-Error values', () => {
    expect(isNetworkError(null)).toBe(false);
    expect(isNetworkError('string')).toBe(false);
  });
});

describe('createResultFromRawText', () => {
  it('wraps text into minimal provider result shape', () => {
    const result = createResultFromRawText('hello');
    expect(result).toEqual({
      answer: { summary: 'hello', keyPoints: [], explanation: '' },
      rawText: 'hello',
    });
  });
});

describe('hasExtractedData', () => {
  it('returns true when extractedInfo has keys', () => {
    expect(hasExtractedData({ extractedInfo: { name: 'x' } })).toBe(true);
  });
  it('returns false when extractedInfo is empty', () => {
    expect(hasExtractedData({ extractedInfo: {} })).toBe(false);
  });
  it('returns false when extractedInfo is null', () => {
    expect(hasExtractedData({ extractedInfo: null as never })).toBe(false);
  });
});

describe('hasMeaningfulExtractionResult', () => {
  it('accepts a quality partial result even when structured fields are empty', () => {
    expect(
      hasMeaningfulExtractionResult({
        extractedInfo: {},
        compactSummary: '候选人具备前端经验',
        quality: {
          contractVersion: 'resume-context-quality-v1',
          state: 'partial',
          corePercentage: 0,
          groups: [],
          acceptedPaths: [],
          extensionPaths: [],
        },
      })
    ).toBe(true);
  });

  it('accepts a legacy summary-only result without retroactive scoring', () => {
    expect(
      hasMeaningfulExtractionResult({
        extractedInfo: {},
        compactSummary: '招聘资深前端工程师',
      })
    ).toBe(true);
  });

  it('rejects an explicit empty quality result even if it has internal prompt text', () => {
    expect(
      hasMeaningfulExtractionResult({
        extractedInfo: {},
        contextPrompt: '模型内部上下文',
        quality: {
          contractVersion: 'resume-context-quality-v1',
          state: 'empty',
          corePercentage: 0,
          groups: [],
          acceptedPaths: [],
          extensionPaths: [],
        },
      })
    ).toBe(false);
  });
});
