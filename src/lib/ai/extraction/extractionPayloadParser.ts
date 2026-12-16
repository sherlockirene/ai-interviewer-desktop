// Shared parsing helpers for extraction responses across resume, job, and combined flows.

import { parseAiStructuredObjectResult } from '../structuredOutput/parseAiStructuredOutput';
import type { AiProviderTransportResult } from '../types';
import {
  recoverPartialExtractionResult,
  type PartialExtractionTarget,
} from './partialResultRecovery';

/** 上下文提取只允许从统一 Provider 原始文本开始解析。 */
type ExtractionSourceField = 'rawText';

type ExtractionPayloadCandidate = {
  /** 候选内容来自统一 Provider 结果的哪个字段。 */
  sourceField: ExtractionSourceField;
  /** 等待解析的当前任务原始文本。 */
  content: string;
};

/** 提取任务只接收统一 Provider transport 结果。 */
export type ExtractionProviderResult = AiProviderTransportResult;

export type ParsedExtractionPayload = {
  /** 当前上下文任务的直接 JSON 对象。 */
  payload: Record<string, unknown>;
  /** 命中内容的统一 Provider 字段。 */
  sourceField: ExtractionSourceField;
  /** 是否来自截断响应的任务级安全恢复。 */
  partial?: true;
  /** 截断恢复主动丢弃的字段路径。 */
  discardedPaths?: string[];
};

const isObjectRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parseJsonContent = (content: string): Record<string, unknown> | null => {
  const direct = parseAiStructuredObjectResult(content);
  if (direct.success) {
    return direct.data;
  }
  return null;
};

const parseJsonCandidate = (content: string): unknown => {
  const direct = parseJsonContent(content);
  if (direct) {
    return direct;
  }

  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return null;
  }

  return parseJsonContent(jsonMatch[0]);
};

const parseStrictJsonObject = (
  /** 待判断是否为完整 JSON 对象的原始文本。 */
  content: string
): Record<string, unknown> | null => {
  try {
    const parsed = JSON.parse(content) as unknown;
    return isObjectRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const buildPayloadCandidates = (
  /** Provider 返回的统一原始 transport 结果。 */
  result: ExtractionProviderResult
): ExtractionPayloadCandidate[] => {
  const candidates: ExtractionPayloadCandidate[] = [];
  if (result.rawText?.trim()) {
    candidates.push({
      sourceField: 'rawText',
      content: result.rawText.trim(),
    });
  }
  return candidates;
};

/**
 * Attempts to extract the first valid JSON object payload from a provider result.
 */
export const parseExtractionPayload = (
  /** Provider 返回的统一原始 transport 结果。 */
  result: ExtractionProviderResult,
  /** 当前上下文任务类型，用于选择任务级截断恢复契约。 */
  target: PartialExtractionTarget = 'resume'
): ParsedExtractionPayload | null => {
  for (const candidate of buildPayloadCandidates(result)) {
    const strictPayload = parseStrictJsonObject(candidate.content);
    if (strictPayload) {
      return {
        payload: strictPayload,
        sourceField: candidate.sourceField,
      };
    }

    const recovered = recoverPartialExtractionResult(candidate.content, target);
    if (recovered) {
      return {
        payload: recovered.payload,
        sourceField: candidate.sourceField,
        partial: true,
        discardedPaths: recovered.discardedPaths,
      };
    }

    const parsed = parseJsonCandidate(candidate.content);
    if (isObjectRecord(parsed)) {
      return { payload: parsed, sourceField: candidate.sourceField };
    }
  }

  return null;
};
