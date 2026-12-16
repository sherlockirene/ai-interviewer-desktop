// Normalization helpers for interview replay storage.

import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewCardQuery,
  InterviewListQuery,
  InterviewSession,
  InterviewSessionCreateInput,
} from 'shared/interview-replay/types';

// Normalizes list query defaults for session listing.
export const normalizeListQuery = (query: InterviewListQuery) => ({
  limit: query.limit ?? 50,
  offset: query.offset ?? 0,
  order: query.order ?? 'desc',
  query: query.query?.trim() ?? '',
  tags: normalizeTags(query.tags),
});

// Normalizes list query defaults for card listing.
export const normalizeCardQuery = (query: InterviewCardQuery) => ({
  offset: query.offset ?? 0,
  limit: query.limit && query.limit > 0 ? query.limit : 50,
  query: query.query?.trim() ?? '',
  tags: normalizeTags(query.tags),
});

// Normalizes incoming session create input.
export const normalizeSession = (
  input: InterviewSessionCreateInput
): InterviewSession => ({
  id: input.id,
  title: input.title,
  description: input.description ?? '',
  interviewer: input.interviewer ?? '',
  startedAt: input.startedAt,
  endedAt: input.endedAt ?? null,
  tags: normalizeTags(input.tags),
  metadata: input.metadata ?? {},
});

// Normalizes incoming card create input.
export const normalizeCard = (
  input: InterviewCardCreateInput
): InterviewCard => ({
  cardId: input.cardId,
  interviewId: input.interviewId,
  questionText: input.questionText,
  answerText: input.answerText,
  summary: input.summary,
  keyPoints: input.keyPoints,
  explanation: input.explanation,
  reasoning: input.reasoning,
  createdAt: input.createdAt,
  tags: input.tags ?? [],
  metadata: input.metadata,
  inputImages: input.inputImages,
  finalTokenUsage: input.finalTokenUsage,
  provider: input.provider,
  /** 中文：本次 AI 结果实际使用的模型名称。 */
  model: input.model,
  /** 中文：本次 AI 请求的公共性能统计。 */
  performance: input.performance,
});

// Normalizes and trims tag input values.
export const normalizeTags = (tags?: string[]) => {
  if (!tags) {
    return [];
  }
  const trimmed: string[] = [];
  for (const tag of tags) {
    const next = tag.trim();
    if (next.length > 0) {
      trimmed.push(next);
    }
  }
  return trimmed;
};

// Parses a JSON array payload with a fallback.
export const parseJsonArray = (
  value: unknown,
  fallback: string[]
): string[] => {
  if (typeof value !== 'string') {
    return fallback;
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      return fallback;
    }
    const items: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string') {
        items.push(item);
      }
    }
    return items;
  } catch {
    return fallback;
  }
};

// Parses a JSON object payload with a fallback.
export const parseJsonObject = (
  value: unknown,
  fallback: Record<string, unknown>
): Record<string, unknown> => {
  if (typeof value !== 'string') {
    return fallback;
  }
  try {
    const parsed = JSON.parse(value) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') {
      return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
};
