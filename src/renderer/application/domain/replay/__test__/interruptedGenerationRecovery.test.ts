// 持久化生成状态在进程重启后的恢复测试。
import { describe, expect, it } from 'vitest';
import {
  recoverInterruptedCardMetadata,
  recoverInterruptedSessionMetadata,
} from '../interruptedGenerationRecovery';

describe('interruptedGenerationRecovery', () => {
  it('converts interrupted card review and interviewer states to retryable errors', () => {
    const result = recoverInterruptedCardMetadata(
      {
        review: {
          version: 1,
          status: 'generating',
          inputHash: 'hash-1',
          inputCompleteness: 'with_candidate_answer',
          intent: '',
          expectedCapabilities: [],
          reviewFocus: '',
          priority: 'medium',
        },
        interviewerAssessment: { status: 'generating', updatedAt: 10 },
        nextQuestionDraft: {
          status: 'generating',
          sourceCardId: 'card-1',
          createdAt: 10,
          updatedAt: 10,
        },
      },
      100
    );

    expect(result.changed).toBe(true);
    expect(result.metadata).toMatchObject({
      review: {
        status: 'error',
        error: { code: 'generation_interrupted', retryable: true },
      },
      interviewerAssessment: {
        status: 'error',
        error: { code: 'generation_interrupted', retryable: true },
      },
      nextQuestionDraft: {
        status: 'error',
        error: { code: 'generation_interrupted', retryable: true },
      },
    });
  });

  it('converts interrupted session reviews to retryable errors', () => {
    const result = recoverInterruptedSessionMetadata(
      {
        review: {
          version: 1,
          status: 'generating',
          sourceCardCount: 1,
          sourceCardIds: ['card-1'],
          unreviewedCardIds: [],
        },
        interviewerReview: {
          status: 'generating',
          assessedCardIds: ['card-1'],
          unassessedCardIds: [],
          updatedAt: 10,
        },
      },
      100
    );

    expect(result.changed).toBe(true);
    expect(result.metadata).toMatchObject({
      review: {
        status: 'error',
        error: { code: 'generation_interrupted', retryable: true },
      },
      interviewerReview: {
        status: 'error',
        error: { code: 'generation_interrupted', retryable: true },
      },
    });
  });

  it('进程恢复时保留旧单卡结果，只结束嵌套的生成尝试', () => {
    const result = recoverInterruptedCardMetadata(
      {
        review: {
          version: 2,
          status: 'ready',
          inputHash: 'old-hash',
          inputCompleteness: 'with_reference',
          intent: '旧的考察意图',
          expectedCapabilities: ['旧能力'],
          reviewFocus: '旧复习重点',
          priority: 'high',
          attempt: {
            /** 中文：模拟程序退出时尚未结束的新一轮尝试。 */
            status: 'generating',
          },
        },
      },
      100
    );

    expect(result.metadata.review).toMatchObject({
      status: 'ready',
      intent: '旧的考察意图',
      attempt: {
        status: 'error',
        error: { code: 'generation_interrupted' },
      },
    });
  });

  it('进程恢复时保留旧整轮报告，只结束嵌套的生成尝试', () => {
    const previousResult = { report: 'previous-session-review' };
    const result = recoverInterruptedSessionMetadata(
      {
        review: {
          version: 2,
          status: 'ready',
          sourceCardCount: 1,
          sourceCardIds: ['card-1'],
          unreviewedCardIds: [],
          result: previousResult,
          attempt: {
            /** 中文：模拟程序退出时尚未结束的新一轮整轮尝试。 */
            status: 'generating',
          },
        },
      },
      100
    );

    expect(result.metadata.review).toMatchObject({
      status: 'ready',
      result: previousResult,
      attempt: {
        status: 'error',
        error: { code: 'generation_interrupted' },
      },
    });
  });

  it('进程恢复时识别顶层 generating 下的旧单卡结果', () => {
    const result = recoverInterruptedCardMetadata(
      {
        review: {
          version: 2,
          status: 'generating',
          inputHash: 'new-hash',
          inputCompleteness: 'with_candidate_answer',
          intent: '旧的考察意图',
          expectedCapabilities: ['旧能力'],
          reviewFocus: '旧复习重点',
          priority: 'high',
          attempt: {
            /** 中文：模拟新契约中带旧结果的未完成单卡尝试。 */
            status: 'generating',
            inputHash: 'new-hash',
            inputCompleteness: 'with_candidate_answer',
            previousStatus: 'ready',
            previousInputHash: 'old-hash',
            previousInputCompleteness: 'with_reference',
          },
        },
      },
      100
    );

    expect(result.metadata.review).toMatchObject({
      status: 'ready',
      inputHash: 'old-hash',
      inputCompleteness: 'with_reference',
      intent: '旧的考察意图',
      attempt: {
        status: 'error',
        previousStatus: 'ready',
        error: { code: 'generation_interrupted' },
      },
    });
  });

  it('进程恢复时识别顶层 generating 下的旧整轮报告', () => {
    const previousResult = { report: 'previous-session-review' };
    const result = recoverInterruptedSessionMetadata(
      {
        review: {
          version: 2,
          status: 'generating',
          sourceCardCount: 1,
          sourceCardIds: ['card-1'],
          unreviewedCardIds: [],
          result: previousResult,
          attempt: {
            /** 中文：模拟新契约中带旧报告的未完成整轮尝试。 */
            status: 'generating',
            previousStatus: 'stale',
          },
        },
      },
      100
    );

    expect(result.metadata.review).toMatchObject({
      status: 'stale',
      result: previousResult,
      attempt: {
        status: 'error',
        previousStatus: 'stale',
        error: { code: 'generation_interrupted' },
      },
    });
  });
});
