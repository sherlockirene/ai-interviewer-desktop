// Shared parsing helpers for the OpenAI-compatible runner.
import type { AiUsage } from '../../types';

export type OpenAiCompatibleDelta = Record<string, unknown> & {
  content?: string | null;
};

export type OpenAiCompatibleMessage = Record<string, unknown> & {
  content?: string | null;
};

export type OpenAiCompatibleChoice = {
  delta?: OpenAiCompatibleDelta;
  message?: OpenAiCompatibleMessage;
  /** OpenAI-compatible 协议的流式结束原因。 */
  finish_reason?: string | null;
};

export type OpenAiCompatibleResponse = {
  id?: string;
  model?: string;
  choices?: OpenAiCompatibleChoice[];
  usage?: Record<string, unknown>;
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const extractOpenAiCompatibleJsonPayload = (
  providerLabel: string,
  content: string
): string => {
  const trimmed = content.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed;
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return trimmed.slice(start, end + 1);
  }
  throw new Error(`${providerLabel} response did not include JSON content.`);
};

export const readFirstOpenAiCompatibleChoice = (
  payload: OpenAiCompatibleResponse
): OpenAiCompatibleChoice =>
  Array.isArray(payload.choices) ? payload.choices[0] ?? {} : {};

const asFiniteNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

export const readOpenAiCompatibleUsage = (
  payload: OpenAiCompatibleResponse
): AiUsage | undefined => {
  if (!isRecord(payload.usage)) {
    return undefined;
  }
  const promptTokens = asFiniteNumber(payload.usage.prompt_tokens);
  const completionTokens = asFiniteNumber(payload.usage.completion_tokens);
  const totalTokens = asFiniteNumber(payload.usage.total_tokens);
  const quantity = (promptTokens ?? 0) + (completionTokens ?? 0) || (totalTokens ?? 0);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return undefined;
  }
  return {
    unit: 'token',
    quantity,
    ...(promptTokens !== undefined ? { inputQuantity: promptTokens } : {}),
    ...(completionTokens !== undefined
      ? { outputQuantity: completionTokens }
      : {}),
  };
};
