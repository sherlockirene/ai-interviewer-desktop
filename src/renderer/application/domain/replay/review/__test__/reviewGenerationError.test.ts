import { describe, expect, it } from 'vitest';

import { mapReviewGenerationError } from '../reviewGenerationError';

describe('mapReviewGenerationError', () => {
  it('重复生成旧题应报告模型输出问题而不是服务调用失败', () => {
    expect(mapReviewGenerationError(new Error('mock_question_repeated'), 'next-question-draft')).toMatchObject({ code: 'mock_question_repeated', retryable: true });
  });
  it('maps missing first-question context to actionable direction guidance', () => {
    expect(
      mapReviewGenerationError(
        new Error('interviewer_first_question_direction_required'),
        'interviewer-first-question'
      )
    ).toEqual({
      code: 'interviewer_first_question_direction_required',
      message: '没有可用的简历、岗位或知识库内容，请至少填写一个出题方向。',
      retryable: false,
    });
  });

  it('maps invalid first-question output to a safe retryable message', () => {
    expect(
      mapReviewGenerationError(
        new Error('invalid_interviewer_first_question'),
        'interviewer-first-question' as never
      )
    ).toEqual({
      code: 'invalid_interviewer_first_question',
      message: '模型未生成有效的第一道面试题，请重试或更换模型。',
      retryable: true,
    });
  });

  it('maps model output errors to task-specific safe messages', () => {
    expect(
      mapReviewGenerationError(
        new Error('invalid_interviewer_session_review'),
        'interviewer-session-review'
      )
    ).toEqual({
      code: 'invalid_interviewer_session_review',
      message: '模型未生成有效的整轮评分，请重试或更换模型。',
      retryable: true,
    });
  });

  it('maps app errors without keeping the provider message', () => {
    expect(
      mapReviewGenerationError(
        { code: 'timeout', message: 'provider stack trace' },
        'replay-session-review'
      )
    ).toEqual({
      code: 'timeout',
      message: '生成超时，请稍后重试；内容较长时可减少卡片后再生成。',
      retryable: true,
    });
  });

  it('marks missing candidate answers as not retryable', () => {
    expect(
      mapReviewGenerationError(
        new Error('candidate_answer_required'),
        'interviewer-assessment'
      )
    ).toEqual({
      code: 'candidate_answer_required',
      message: '请先保存候选人的实际回答。',
      retryable: false,
    });
  });

  it('explains when no complete v2 card review can support a session report', () => {
    expect(
      mapReviewGenerationError(
        new Error('candidate_session_requires_included_cards'),
        'replay-session-review'
      )
    ).toEqual({
      code: 'candidate_session_source_required',
      message:
        '没有可用于整轮聚合的完整单卡复盘，请先补齐实际回答和五维单卡复盘，必要时更换能力更强的模型。',
      retryable: true,
    });
  });

  it('maps unknown provider failures without exposing raw details', () => {
    expect(
      mapReviewGenerationError(
        new Error('connection failed for api-key=secret'),
        'replay-card-review'
      )
    ).toEqual({
      code: 'provider_error',
      message: 'AI 服务调用失败，请检查模型服务后重试。',
      retryable: true,
    });
  });

  it('preserves the stable local error when session cards change during review', () => {
    expect(
      mapReviewGenerationError(
        new Error('session_cards_changed'),
        'replay-session-review'
      )
    ).toEqual({
      code: 'session_cards_changed',
      message: 'session_cards_changed',
      retryable: true,
    });
  });
});
