// 面试上下文 Prompt 构造器，供会话持久化与 AI 运行时共同复用。

import { getAllJobFieldDefinitions } from 'lib/ai/extraction/schemas/jobSchema';
import { getAllResumeFieldDefinitions } from 'lib/ai/extraction/schemas/resumeSchema';
import type { JobDescriptionInfo, ResumeInfo } from './types';

/** 单类原始上下文最大字符数，避免旧数据无限放大请求。 */
const RAW_CONTEXT_LIMIT = 8_000;

/** 需要生成本地上下文 Prompt 的业务目标。 */
export type InterviewContextTarget = 'resume' | 'job';

/** 可用于生成后续请求上下文的简历或岗位数据。 */
type InterviewContextSource = ResumeInfo | JobDescriptionInfo | undefined;

const isMeaningfulStructuredValue = (
  /** 待判断的结构字段值。 */ value: unknown
): boolean => {
  if (value === null || value === undefined) {
    return false;
  }
  if (typeof value === 'string') {
    return value.trim().length > 0;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  if (typeof value === 'boolean') {
    return true;
  }
  if (Array.isArray(value)) {
    return value.some(isMeaningfulStructuredValue);
  }
  if (typeof value === 'object') {
    return Object.values(value).some(isMeaningfulStructuredValue);
  }
  return false;
};

const formatUnknownFieldLabel = (
  /** 未在固定 Schema 中声明的字段名。 */ key: string
): string =>
  key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, char => char.toUpperCase());

const formatStructuredValue = (
  /** 已清洗、准备写入本地上下文的字段值。 */ value: unknown
): string => {
  if (Array.isArray(value)) {
    return value.map(formatStructuredValue).join(' / ');
  }
  if (typeof value === 'object' && value !== null) {
    return JSON.stringify(value);
  }
  return String(value ?? '');
};

const buildStructuredBlock = (
  /** 当前需要生成上下文的结构目标。 */ target: InterviewContextTarget,
  /** 已清洗的简历或岗位结构字段。 */
  extractedInfo: Record<string, unknown> | undefined
): string | undefined => {
  if (!extractedInfo || !isMeaningfulStructuredValue(extractedInfo)) {
    return undefined;
  }

  const definitions =
    target === 'resume'
      ? getAllResumeFieldDefinitions()
      : getAllJobFieldDefinitions();
  const labelMap = new Map(definitions.map(field => [field.key, field.label]));
  const orderedKeys = [
    ...definitions.map(field => field.key),
    ...Object.keys(extractedInfo).filter(key => !labelMap.has(key)),
  ];
  const lines = orderedKeys.flatMap(key => {
    const value = extractedInfo[key];
    if (!isMeaningfulStructuredValue(value)) {
      return [];
    }
    const label = labelMap.get(key) ?? formatUnknownFieldLabel(key);
    return [`- ${label}: ${formatStructuredValue(value)}`];
  });

  if (lines.length === 0) {
    return undefined;
  }

  return [target === 'resume' ? '候选人上下文' : '岗位上下文', ...lines].join(
    '\n'
  );
};

/**
 * 从已经过任务解释与质量清洗的结构字段本地生成上下文 Prompt。
 *
 * 解释器和运行时共用此入口，确保 AI 返回的内部 contextPrompt 不会成为
 * 业务结果或后续请求上下文的来源。
 */
export const buildInterviewPromptContextFromExtractedInfo = (
  /** 当前上下文任务的目标类型。 */ target: InterviewContextTarget,
  /** 已完成别名适配和无效内容清洗的结构字段。 */
  extractedInfo: Record<string, unknown> | undefined
): string => buildStructuredBlock(target, extractedInfo) ?? '';

const buildFallbackBlock = (
  /** 当前区块对应的上下文目标。 */ target: InterviewContextTarget,
  /** 没有结构数据时的原文区块标题。 */ title: string,
  /** 简历或岗位上下文源数据。 */ source: InterviewContextSource
): string | undefined => {
  const structuredBlock = buildStructuredBlock(target, source?.extractedInfo);
  if (structuredBlock) {
    return structuredBlock;
  }
  const rawText = source?.rawText?.trim();
  return rawText
    ? `${title}原文：\n${rawText.slice(0, RAW_CONTEXT_LIMIT)}`
    : undefined;
};

/**
 * 构造可注入 AI 的会话级简历与岗位上下文。
 *
 * 优先从已清洗结构数据本地生成；没有结构数据时，回退到受长度限制的原文。
 */
export const buildInterviewPromptContext = (
  /** 当前会话的简历上下文。 */ resume: ResumeInfo | undefined,
  /** 当前会话的岗位上下文。 */ jobDescription: JobDescriptionInfo | undefined
): string =>
  [
    buildFallbackBlock('resume', '候选人简历', resume),
    buildFallbackBlock('job', '目标岗位', jobDescription),
  ]
    .filter((block): block is string => Boolean(block))
    .join('\n\n');
