// 复盘与评分生成的安全错误映射，隔离供应商原始异常。

import {
  isAiTimeoutError,
  isAppError,
} from 'renderer/application/flows/ai/aiRequestErrors';

import type { ReviewSafeError } from './types';

/** 需要生成 AI 结果的复盘领域任务类型。 */
export type ReviewGenerationTask =
  | 'replay-card-review'
  | 'replay-session-review'
  | 'interviewer-first-question'
  | 'interviewer-assessment'
  | 'next-question-draft'
  | 'interviewer-session-review';

/** 模型未产生可用结构化结果时，按任务显示的稳定错误信息。 */
const INVALID_RESULT_ERROR_BY_TASK: Record<
  ReviewGenerationTask,
  ReviewSafeError
> = {
  'replay-card-review': {
    code: 'invalid_replay_card_review',
    message: '模型未生成有效的单卡复盘，请重试或更换模型。',
    retryable: true,
  },
  'replay-session-review': {
    code: 'invalid_replay_session_review',
    message: '模型未生成有效的本轮复盘，请重试或更换模型。',
    retryable: true,
  },
  'interviewer-first-question': {
    code: 'invalid_interviewer_first_question',
    message: '模型未生成有效的第一道面试题，请重试或更换模型。',
    retryable: true,
  },
  'interviewer-assessment': {
    code: 'invalid_interviewer_assessment',
    message: '模型未生成有效的单题评分，请重试或更换模型。',
    retryable: true,
  },
  'next-question-draft': {
    code: 'invalid_next_question_draft',
    message: '模型未生成有效的下一题草稿，请重试或更换模型。',
    retryable: true,
  },
  'interviewer-session-review': {
    code: 'invalid_interviewer_session_review',
    message: '模型未生成有效的整轮评分，请重试或更换模型。',
    retryable: true,
  },
};

/** 共享 AppError 错误码对应的用户安全提示与重试策略。 */
const ERROR_BY_APP_CODE: Record<string, ReviewSafeError> = {
  permission_denied: {
    code: 'permission_denied',
    message: '当前账号无权使用 AI 生成，请登录或检查套餐。',
    retryable: false,
  },
  provider_not_configured: {
    code: 'provider_not_configured',
    message: '请先在设置中完成 AI 服务配置。',
    retryable: false,
  },
  provider_source_not_selected: {
    code: 'provider_source_not_selected',
    message: '请先在设置中选择 AI 服务。',
    retryable: false,
  },
  retryable: {
    code: 'retryable',
    message: 'AI 服务暂时不可用，请稍后重试。',
    retryable: true,
  },
  timeout: {
    code: 'timeout',
    message: '生成超时，请稍后重试；内容较长时可减少卡片后再生成。',
    retryable: true,
  },
  fatal: {
    code: 'fatal',
    message: 'AI 服务返回不可恢复错误，请检查模型配置。',
    retryable: false,
  },
};

const PROVIDER_ERROR: ReviewSafeError = {
  code: 'provider_error',
  message: 'AI 服务调用失败，请检查模型服务后重试。',
  retryable: true,
};

const CANDIDATE_ANSWER_REQUIRED_ERROR: ReviewSafeError = {
  code: 'candidate_answer_required',
  message: '请先保存候选人的实际回答。',
  retryable: false,
};

const CANDIDATE_SESSION_SOURCE_REQUIRED_ERROR: ReviewSafeError = {
  code: 'candidate_session_source_required',
  message:
    '没有可用于整轮聚合的完整单卡复盘，请先补齐实际回答和五维单卡复盘，必要时更换能力更强的模型。',
  retryable: true,
};

/** 首题完全没有有效上下文时，引导用户补充最低限度的方向。 */
const FIRST_QUESTION_DIRECTION_REQUIRED_ERROR: ReviewSafeError = {
  code: 'interviewer_first_question_direction_required',
  message: '没有可用的简历、岗位或知识库内容，请至少填写一个出题方向。',
  retryable: false,
};

const GENERATION_INTERRUPTED_ERROR: ReviewSafeError = {
  code: 'generation_interrupted',
  message: '上次生成因程序退出或中断而未完成，请重试。',
  retryable: true,
};

/**
 * 整轮复盘输入在生成期间发生变化时使用的稳定错误。
 * 这是客户端主动拒绝旧结果，不是 provider 故障，因此保留原有业务错误码。
 */
const SESSION_CARDS_CHANGED_ERROR: ReviewSafeError = {
  code: 'session_cards_changed',
  message: 'session_cards_changed',
  retryable: true,
};

const readErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : '';

const isInvalidResultError = (message: string): boolean =>
  message === 'invalid_ai_result' ||
  message === 'invalid_replay_card_review' ||
  message === 'invalid_replay_session_review' ||
  message === 'invalid_interviewer_first_question' ||
  message === 'invalid_interviewer_assessment' ||
  message === 'invalid_next_question_suggestion' ||
  message === 'invalid_next_question_draft' ||
  message === 'invalid_interviewer_session_review';

/**
 * 将底层 AI 异常归一为可持久化、可展示的复盘安全错误。
 *
 * @param error 底层执行链路抛出的异常；不得把其中原始 message 直接展示给用户。
 * @param task 当前失败的复盘或评分任务，用于选择模型结果无效时的提示。
 */
export const mapReviewGenerationError = (
  error: unknown,
  task: ReviewGenerationTask
): ReviewSafeError => {
  if (isAiTimeoutError(error)) {
    return ERROR_BY_APP_CODE.timeout;
  }
  if (isAppError(error)) {
    if (error.code === 'invalid_ai_result') {
      return INVALID_RESULT_ERROR_BY_TASK[task];
    }
    const appError = ERROR_BY_APP_CODE[error.code];
    if (appError) {
      return appError;
    }
  }
  const message = readErrorMessage(error);
  if (message === 'mock_question_repeated') {
    return {
      code: 'mock_question_repeated',
      message: '模型重复生成了已问过的问题，回答已保存，请重试或更换模型。',
      retryable: true,
    };
  }
  if (message === 'candidate_answer_required') {
    return CANDIDATE_ANSWER_REQUIRED_ERROR;
  }
  if (message === 'candidate_session_requires_included_cards') {
    return CANDIDATE_SESSION_SOURCE_REQUIRED_ERROR;
  }
  if (message === 'interviewer_first_question_direction_required') {
    return FIRST_QUESTION_DIRECTION_REQUIRED_ERROR;
  }
  if (message === 'generation_interrupted') {
    return GENERATION_INTERRUPTED_ERROR;
  }
  if (message === 'session_cards_changed') {
    return SESSION_CARDS_CHANGED_ERROR;
  }
  if (isInvalidResultError(message)) {
    return INVALID_RESULT_ERROR_BY_TASK[task];
  }
  return PROVIDER_ERROR;
};
