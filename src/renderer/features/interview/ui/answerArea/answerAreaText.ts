// Shared UI text and style tokens for the AnswerArea component family.
import { createI18nTextProxy } from 'i18n/proxyText';

const ANSWER_AREA_TEXT_FALLBACK = {
  summary: 'Summary',
  keyPoints: 'Key Points',
  reasoning: 'Thinking',
  notSaved: '回答已生成，但尚未保存',
  /** 中文：QA 单卡视觉使用的精简状态文案。 */
  qa: {
    requestingLabel: '正在准备回答',
    requestingDetail: '正在连接模型，收到内容后会逐步显示。',
    streamingLabel: '正在生成回答',
    streamingDetail: '内容正在整理中，可以先阅读已经出现的部分。',
    partialFailureLabel: '连接中断，已保留当前回答',
    partialFailureDetail: '已有内容仍然有效，可以直接阅读或重新生成完整回答。',
    memorySearchDegraded: '本次回答未使用长期记忆',
  },
  stream: {
    starting: 'Connecting to model...',
    streaming: 'Streaming response...',
    fallbackBatch: 'Stream degraded, finishing with stable mode.',
    waiting: 'Waiting for the first token...',
    previewTitle: 'Live Structured Response',
    previewSummaryEmpty: 'Summary is being structured.',
    previewKeyPointsEmpty: 'Key points are being structured.',
    previewExplanationEmpty: 'Explanation is being structured.',
    previewReasoningEmpty: 'Reasoning is being generated...',
    fallbackHint:
      'Model stream degraded. Final content will arrive with stable mode.',
    field: {
      pending: 'Pending',
      streaming: 'Streaming',
      done: 'Done',
    },
  },
  error: {
    label: 'Failed to generate answer.',
    detail: 'Please try again.',
  },
  empty: {
    summary: 'Summary will appear here.',
    keyPoints: 'Key points will appear here.',
  },
  explanation: {
    heading: 'Explanation',
    show: 'Show',
    hide: 'Hide',
    placeholder: 'No explanation available yet.',
  },
  code: {
    fallbackLabel: 'code',
    copy: 'Copy',
    copied: 'Copied',
    copyAria: 'Copy code block',
  },
} as const;

export const ANSWER_AREA_TEXT = createI18nTextProxy(
  'interview',
  'answerArea',
  ANSWER_AREA_TEXT_FALLBACK
);

export const ANSWER_AREA_MARKDOWN_TEXT = {
  codeFallbackLabel: ANSWER_AREA_TEXT.code.fallbackLabel,
  copy: ANSWER_AREA_TEXT.code.copy,
  copied: ANSWER_AREA_TEXT.code.copied,
  copyAria: ANSWER_AREA_TEXT.code.copyAria,
} as const;

export const STREAM_BADGE_CLASS = {
  pending:
    'bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)] ring-[var(--ui-border)]',
  streaming:
    'bg-[var(--ui-series-3-surface)] text-[var(--chart-3)] ring-[var(--ui-series-3-border)]',
  done: 'bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)] ring-[var(--ui-status-success-border)]',
} as const;
