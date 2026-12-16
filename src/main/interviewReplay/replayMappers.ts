// Row mappers for interview replay storage.

import type {
  InterviewCard,
  InterviewSession,
  ReplayCardDetail,
  ReplayCardListItem,
} from 'shared/interview-replay/types';

import {
  readMetadataExplanation,
  readMetadataKeyPoints,
  readMetadataReasoning,
} from './replayMetadata';
import { parseJsonArray, parseJsonObject } from './replayNormalize';

// Maps a session row into a domain session model.
export const rowToSession = (
  row: Record<string, unknown>
): InterviewSession => ({
  id: String(row.id),
  title: String(row.title),
  description: String(row.description ?? ''),
  interviewer: String(row.interviewer ?? ''),
  startedAt: Number(row.startedAt),
  endedAt:
    row.endedAt === null || row.endedAt === undefined
      ? null
      : Number(row.endedAt),
  tags: parseJsonArray(row.tags, []),
  metadata: parseJsonObject(row.metadata, {}),
});

// Maps a card row into a domain card model.
export const rowToCard = (row: Record<string, unknown>): InterviewCard => ({
  cardId: String(row.cardId),
  interviewId: String(row.interviewId),
  questionText: String(row.questionText),
  answerText: row.answerText ? String(row.answerText) : undefined,
  summary: row.summary ? String(row.summary) : undefined,
  createdAt: Number(row.createdAt),
  tags: parseJsonArray(row.tags, []),
  keyPoints: readMetadataKeyPoints(row.metadata),
  explanation: readMetadataExplanation(row.metadata),
  reasoning: readMetadataReasoning(row.metadata),
  metadata: row.metadata ? parseJsonObject(row.metadata, {}) : undefined,
  inputImages: row.inputImages
    ? parseJsonArray(row.inputImages, [])
    : undefined,
  finalTokenUsage: row.finalTokenUsage
    ? (parseJsonObject(row.finalTokenUsage, {}) as {
        input: number;
        output: number;
        textInputTokens?: number;
        imageInputTokens?: number;
        audioInputTokens?: number;
        videoInputTokens?: number;
        cachedInputTokens?: number;
        rawUsagePayload?: unknown;
      })
    : undefined,
  provider: row.provider
    ? (parseJsonObject(row.provider, {}) as {
        id: string;
        displayName: string;
      })
    : undefined,
  /** 中文：从数据库恢复本次 AI 结果实际使用的模型。 */
  model: row.model ? String(row.model) : undefined,
  performance: row.performance
    ? (parseJsonObject(row.performance, {}) as {
        totalDurationMs: number;
        firstTokenLatencyMs?: number;
        lastDeltaAt?: number;
        streamDeltaCount: number;
        streamFallbackOccurred: boolean;
        promptTokens?: number;
      })
    : undefined,
});

export const rowToCardListItem = (
  row: Record<string, unknown>
): ReplayCardListItem => {
  const answerStatusRaw = row.answerStatus;
  const answerStatus =
    answerStatusRaw === 'done' || answerStatusRaw === 'partial'
      ? answerStatusRaw
      : undefined;
  return {
    cardId: String(row.cardId),
    interviewId: String(row.interviewId),
    questionText: String(row.questionText),
    createdAt: Number(row.createdAt),
    answerStatus,
    metadata: row.metadata ? parseJsonObject(row.metadata, {}) : undefined,
    inputImages: row.inputImages
      ? parseJsonArray(row.inputImages, [])
      : undefined,
  };
};

export const rowToCardDetail = (
  row: Record<string, unknown>
): ReplayCardDetail => ({
  cardId: String(row.cardId),
  interviewId: String(row.interviewId),
  summary: row.summary ? String(row.summary) : undefined,
  keyPoints: readMetadataKeyPoints(row.metadata),
  explanation: readMetadataExplanation(row.metadata),
  reasoning: readMetadataReasoning(row.metadata),
  metadata: row.metadata ? parseJsonObject(row.metadata, {}) : undefined,
  inputImages: row.inputImages
    ? parseJsonArray(row.inputImages, [])
    : undefined,
  finalTokenUsage: row.finalTokenUsage
    ? (parseJsonObject(row.finalTokenUsage, {}) as {
        input: number;
        output: number;
        textInputTokens?: number;
        imageInputTokens?: number;
        audioInputTokens?: number;
        videoInputTokens?: number;
        cachedInputTokens?: number;
        rawUsagePayload?: unknown;
      })
    : undefined,
  provider: row.provider
    ? (parseJsonObject(row.provider, {}) as {
        id: string;
        displayName: string;
      })
    : undefined,
  /** 中文：从数据库恢复本次 AI 结果实际使用的模型。 */
  model: row.model ? String(row.model) : undefined,
  performance: row.performance
    ? (parseJsonObject(row.performance, {}) as {
        totalDurationMs: number;
        firstTokenLatencyMs?: number;
        lastDeltaAt?: number;
        streamDeltaCount: number;
        streamFallbackOccurred: boolean;
        promptTokens?: number;
      })
    : undefined,
});
