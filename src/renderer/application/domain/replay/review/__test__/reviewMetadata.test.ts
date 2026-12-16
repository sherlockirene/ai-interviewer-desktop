import {
  markCardReviewStaleIfInputChanged,
  markCandidateSessionReviewStale,
  mergeCandidateSessionReviewError,
  mergeCandidateSessionReviewGenerating,
  mergeCardReviewError,
  mergeCardReviewGenerating,
  mergeCardReviewReady,
} from '../reviewMetadata';
import { describe, expect, it } from 'vitest';

describe('reviewMetadata', () => {
  it('writes ready card review without dropping existing metadata', () => {
    const metadata = mergeCardReviewReady(
      { tags: ['frontend'] },
      {
        inputHash: 'hash-1',
        inputCompleteness: 'with_candidate_answer',
        result: {
          intent: '考察性能边界',
          expectedCapabilities: ['前端性能'],
          dimensions: {
            relevance: { score: 80, evidence: '回应了问题核心。' },
            reliability: { score: 75, evidence: '主要判断合理。' },
            coverage: { score: 65, evidence: '遗漏部分边界。' },
            substantiation: { score: 55, evidence: '缺少工程证据。' },
            clarity: { score: 75, evidence: '表达基本清晰。' },
          },
          overall: { summary: '方向正确但证据不足。' },
          candidateAssessment: {
            correctness: 'partial',
            strengths: ['知道缓存'],
            weaknesses: ['混淆渲染'],
            gapAnalysis: '把缓存计算等同于阻止渲染。',
            improvementAdvice: ['补充 React render 机制'],
          },
          reviewFocus: '区分缓存计算和组件渲染',
          priority: 'high',
        },
        generatedAt: 100,
      }
    );

    expect(metadata.tags).toEqual(['frontend']);
    expect(metadata.review.status).toBe('ready');
    expect(metadata.review.version).toBe(2);
    expect(metadata.review.priority).toBe('high');
    expect(metadata.review.scoreProfile).toMatchObject({
      rubricVersion: 1,
      totalScore: 70,
      scoreBand: 'partial',
    });
    expect(metadata.review.scoringCompleteness).toEqual({
      completed: 5,
      expected: 5,
      ratio: 1,
    });
    expect(metadata.review.insightCompleteness).toEqual({
      completed: 10,
      expected: 31,
      ratio: 10 / 31,
    });
  });

  it('keeps partial v2 insights without inventing a total score', () => {
    const metadata = mergeCardReviewReady(
      {},
      {
        inputHash: 'hash-partial',
        inputCompleteness: 'with_candidate_answer',
        result: {
          intent: '考察表达质量',
          expectedCapabilities: ['清晰表达'],
          dimensions: {
            relevance: {
              score: 80,
              evidence: '能够回应主题。',
              detail: { improvementAction: '先给出结论。' },
            },
          },
          overall: { summary: '当前只返回了部分诊断。' },
          reviewFocus: '补齐回答结构',
          priority: 'medium',
        },
        generatedAt: 200,
      }
    );

    expect(metadata.review.version).toBe(2);
    expect(metadata.review.scoreProfile).toBeUndefined();
    expect(metadata.review.scoringCompleteness?.ratio).toBe(0.2);
    expect(metadata.review.insightCompleteness?.completed).toBe(7);
  });

  it('marks ready review stale when input hash changes', () => {
    const metadata = markCardReviewStaleIfInputChanged(
      {
        review: {
          version: 1,
          status: 'ready',
          inputHash: 'old',
          inputCompleteness: 'with_reference',
          intent: '考察缓存',
          expectedCapabilities: [],
          reviewFocus: '复习缓存',
          priority: 'medium',
        },
      },
      'new'
    );

    expect(metadata.review.status).toBe('stale');
  });

  it('writes safe error metadata', () => {
    const metadata = mergeCardReviewError(
      {},
      {
        inputHash: 'hash-1',
        inputCompleteness: 'with_reference',
        code: 'provider_error',
        message: '复盘生成失败',
        retryable: true,
      }
    );

    expect(metadata.review.status).toBe('error');
    expect(metadata.review.error?.code).toBe('provider_error');
  });

  it('保留已有单卡结果，并把本次失败写入复盘尝试状态', () => {
    const readyMetadata = mergeCardReviewReady(
      { tags: ['frontend'] },
      {
        inputHash: 'hash-1',
        inputCompleteness: 'with_candidate_answer',
        result: {
          intent: '考察缓存边界',
          expectedCapabilities: ['React'],
          reviewFocus: '复习缓存',
          priority: 'high',
        },
        generatedAt: 100,
      }
    );

    const failedMetadata = mergeCardReviewError(readyMetadata, {
      inputHash: 'hash-2',
      inputCompleteness: 'with_candidate_answer',
      code: 'provider_error',
      message: '模型服务暂时不可用',
      retryable: true,
    });

    expect(failedMetadata.review).toMatchObject({
      status: 'ready',
      intent: '考察缓存边界',
      expectedCapabilities: ['React'],
      attempt: {
        status: 'error',
        inputHash: 'hash-2',
        error: {
          code: 'provider_error',
          message: '模型服务暂时不可用',
          retryable: true,
        },
      },
    });
    expect(failedMetadata.review.error).toBeUndefined();
  });

  it('已有单卡结果重新生成时只切换尝试状态，不清空旧内容', () => {
    const readyMetadata = mergeCardReviewReady(
      {},
      {
        inputHash: 'hash-1',
        inputCompleteness: 'with_reference',
        result: {
          intent: '考察缓存边界',
          expectedCapabilities: ['React'],
          reviewFocus: '复习缓存',
          priority: 'medium',
        },
        generatedAt: 100,
      }
    );

    const generatingMetadata = mergeCardReviewGenerating(readyMetadata, {
      inputHash: 'hash-2',
      inputCompleteness: 'with_reference',
    });

    expect(generatingMetadata.review).toMatchObject({
      status: 'generating',
      intent: '考察缓存边界',
      attempt: {
        status: 'generating',
        inputHash: 'hash-2',
        inputCompleteness: 'with_reference',
        previousStatus: 'ready',
      },
    });

    const failedMetadata = mergeCardReviewError(generatingMetadata, {
      inputHash: 'hash-2',
      inputCompleteness: 'with_reference',
      code: 'provider_error',
      message: '本次生成失败',
      retryable: true,
    });

    expect(failedMetadata.review).toMatchObject({
      status: 'ready',
      inputHash: 'hash-1',
      intent: '考察缓存边界',
      attempt: {
        status: 'error',
        inputHash: 'hash-2',
      },
    });
  });

  it('重复写入单卡 generating 时仍保留旧结果，失败后可以恢复', () => {
    const readyMetadata = mergeCardReviewReady(
      {},
      {
        inputHash: 'hash-1',
        inputCompleteness: 'with_reference',
        result: {
          intent: '考察缓存边界',
          expectedCapabilities: ['React'],
          reviewFocus: '复习缓存',
          priority: 'medium',
        },
        generatedAt: 100,
      }
    );
    const generatingMetadata = mergeCardReviewGenerating(readyMetadata, {
      inputHash: 'hash-2',
      inputCompleteness: 'with_reference',
    });
    const repeatedGeneratingMetadata = mergeCardReviewGenerating(
      generatingMetadata,
      {
        inputHash: 'hash-2',
        inputCompleteness: 'with_reference',
      }
    );

    expect(repeatedGeneratingMetadata.review).toMatchObject({
      status: 'generating',
      inputHash: 'hash-2',
      intent: '考察缓存边界',
      attempt: { previousStatus: 'ready' },
    });

    const failedMetadata = mergeCardReviewError(
      repeatedGeneratingMetadata,
      {
        inputHash: 'hash-2',
        inputCompleteness: 'with_reference',
        code: 'provider_error',
        message: '本次生成失败',
        retryable: true,
      }
    );

    expect(failedMetadata.review).toMatchObject({
      status: 'ready',
      inputHash: 'hash-1',
      intent: '考察缓存边界',
      attempt: { status: 'error', inputHash: 'hash-2' },
    });
  });

  it('重复写入整轮 generating 时仍保留旧报告，失败后可以恢复', () => {
    const previousResult = { contractVersion: 2 };
    const readyMetadata = {
      review: {
        version: 2 as const,
        status: 'ready' as const,
        sourceCardCount: 1,
        sourceCardIds: ['card-1'],
        unreviewedCardIds: [],
        result: previousResult,
      },
    };
    const generatingMetadata = mergeCandidateSessionReviewGenerating(
      readyMetadata,
      {
        sourceCardCount: 1,
        sourceCardIds: ['card-1'],
        unreviewedCardIds: [],
        inputHash: 'hash-2',
      }
    );
    const repeatedGeneratingMetadata = mergeCandidateSessionReviewGenerating(
      generatingMetadata,
      {
        sourceCardCount: 1,
        sourceCardIds: ['card-1'],
        unreviewedCardIds: [],
        inputHash: 'hash-2',
      }
    );

    expect(repeatedGeneratingMetadata.review).toMatchObject({
      status: 'generating',
      result: previousResult,
      attempt: { previousStatus: 'ready', inputHash: 'hash-2' },
    });

    const failedMetadata = mergeCandidateSessionReviewError(
      repeatedGeneratingMetadata,
      {
        sourceCardCount: 1,
        sourceCardIds: ['card-1'],
        unreviewedCardIds: [],
        inputHash: 'hash-2',
        code: 'provider_error',
        message: '本次生成失败',
        retryable: true,
      }
    );

    expect(failedMetadata.review).toMatchObject({
      status: 'ready',
      result: previousResult,
      attempt: { status: 'error', inputHash: 'hash-2' },
    });
  });

  it('marks an existing candidate session review stale while preserving result', () => {
    const result = { contractVersion: 2 };
    const metadata = markCandidateSessionReviewStale({
      custom: true,
      review: {
        version: 2,
        status: 'ready',
        generatedAt: 100,
        sourceCardCount: 1,
        sourceCardIds: ['card-1'],
        unreviewedCardIds: [],
        result,
      },
    });

    expect(metadata).toMatchObject({
      custom: true,
      review: { version: 2, status: 'stale', result },
    });
  });
});
