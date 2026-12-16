// Shared helper functions for DashScope Native API providers.
// Used by both DashScope provider and AliyunChatProvider (DashScope Native migration).

import type { AiProviderCompletion, AiUsage } from '../../types';
import { mapDashScopeUsage } from './readDashScopeUsage';
import type { DashScopeEndpoint } from './types';
import { normalizeProviderCompletion } from '../stream/providerCompletion';

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

// ---------------------------------------------------------------------------
// URL & header resolution
// ---------------------------------------------------------------------------

const DEFAULT_ENDPOINT: DashScopeEndpoint =
  '/services/aigc/text-generation/generation';

/**
 * Resolves the full request URL for DashScope Native API.
 */
export const resolveDashScopeRequestUrl = (
  baseUrl: string,
  endpoint?: DashScopeEndpoint,
  query?: Record<string, string>
): string => {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const effectiveEndpoint = endpoint ?? DEFAULT_ENDPOINT;
  const useBaseAsEndpoint =
    normalizedBase.endsWith(effectiveEndpoint) ||
    normalizedBase.endsWith('/direct/provider-call');
  const requestTarget = useBaseAsEndpoint
    ? normalizedBase
    : `${normalizedBase}${effectiveEndpoint}`;

  let url: URL;
  let relative = false;
  try {
    url = new URL(requestTarget);
  } catch {
    if (!requestTarget.startsWith('/')) {
      throw new TypeError(`Invalid DashScope base url: ${baseUrl}`);
    }
    relative = true;
    url = new URL(requestTarget, 'http://localhost');
  }
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
  }
  return relative ? `${url.pathname}${url.search}` : url.toString();
};

export const resolveDashScopeHeaders = (input: {
  apiKey: string;
  egressHeaders?: Record<string, string>;
}): Record<string, string> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (input.apiKey.trim().length > 0) {
    headers.Authorization = `Bearer ${input.apiKey}`;
  }
  return {
    ...headers,
    ...(input.egressHeaders ?? {}),
  };
};

// ---------------------------------------------------------------------------
// Error creation
// ---------------------------------------------------------------------------

export const createDashScopeApiError = (
  status: number,
  message: string
): Error => {
  let providerCode: string | undefined;
  let providerMessage: string | undefined;
  let providerRequestId: string | undefined;
  try {
    const payload = JSON.parse(message) as {
      code?: unknown;
      message?: unknown;
      request_id?: unknown;
    };
    providerCode =
      typeof payload.code === 'string' ? payload.code : undefined;
    providerMessage =
      typeof payload.message === 'string' ? payload.message : undefined;
    providerRequestId =
      typeof payload.request_id === 'string' ? payload.request_id : undefined;
  } catch {
    providerMessage = message.trim().length > 0 ? message : undefined;
  }
  const displayMessage = providerMessage ?? message;
  const error = new Error(`DashScope API error: ${status} - ${displayMessage}`);
  error.name = 'AliyunApiError';
  Object.assign(error, {
    status,
    providerCode,
    providerMessage,
    providerRequestId,
  });
  return error;
};

// ---------------------------------------------------------------------------
// Payload extraction
// ---------------------------------------------------------------------------

/**
 * Extracts text content from a DashScope response payload.
 * Handles both text endpoint (string) and multimodal endpoint (content array).
 */
export const resolveContentFromPayload = (payload: {
  output?: {
    choices?: Array<{ message?: { content?: unknown } }>;
  };
  choices?: Array<{ message?: { content?: unknown } }>;
}): string | null => {
  const nativeContent = payload.output?.choices?.[0]?.message?.content;

  // Multimodal endpoint: content is array [{text: "..."}]
  if (Array.isArray(nativeContent) && nativeContent.length > 0) {
    const textItem = nativeContent.find(
      (item): item is { text: string } =>
        isRecord(item) && typeof (item as { text?: string }).text === 'string'
    );
    if (textItem && textItem.text.length > 0) {
      return textItem.text;
    }
  }

  // Text endpoint: content is string
  if (typeof nativeContent === 'string' && nativeContent.length > 0) {
    return nativeContent;
  }

  // Fallback: OpenAI-compatible format
  const compatContent = payload.choices?.[0]?.message?.content;
  if (typeof compatContent === 'string' && compatContent.length > 0) {
    return compatContent;
  }
  return null;
};

/**
 * Extracts reasoning content from a DashScope SSE response payload.
 */
export const resolveReasoningFromPayload = (payload: unknown): string => {
  const p = payload as {
    output?: {
      choices?: Array<{ message?: { reasoning_content?: unknown } }>;
    };
  };
  const reasoning = p.output?.choices?.[0]?.message?.reasoning_content;
  return typeof reasoning === 'string' ? reasoning : '';
};

// ---------------------------------------------------------------------------
// SSE parsing helpers (used by parseLine in provider implementations)
// ---------------------------------------------------------------------------

export type DashScopeSseParseResult = {
  chunkText?: string;
  reasoning?: string;
  model?: string;
  usage?: AiUsage;
  /** DashScope 原生结束原因映射后的统一完成状态。 */
  completion?: AiProviderCompletion;
  /** DashScope 返回的请求 ID。 */
  providerRequestId?: string;
} | null;

/**
 * Parses a single DashScope SSE line into a delta result.
 * Shared between DashScope provider and AliyunChatProvider.
 */
export const parseDashScopeSseLine = (
  rawLine: string,
  currentContent: string
): DashScopeSseParseResult => {
  const line = rawLine.trim();
  if (!line || !line.startsWith('data:')) {
    return null;
  }
  const data = line.slice(5).trim();
  if (!data || data === '[DONE]') {
    return null;
  }
  try {
    const payload = JSON.parse(data) as {
      model?: unknown;
      request_id?: unknown;
      id?: unknown;
      usage?: unknown;
      output?: {
        text?: unknown;
        choices?: Array<{
          message?: {
            content?: unknown;
            reasoning_content?: unknown;
          };
          finish_reason?: unknown;
        }>;
      };
      choices?: Array<{
        delta?: { content?: unknown };
        message?: { content?: unknown };
        finish_reason?: unknown;
      }>;
    };

    const outputChoice = payload.output?.choices?.[0];
    const compatibleChoice = payload.choices?.[0];
    const finishReason =
      outputChoice?.finish_reason ?? compatibleChoice?.finish_reason;
    const completion = normalizeProviderCompletion(finishReason);
    const providerRequestId =
      typeof payload.request_id === 'string'
        ? payload.request_id
        : typeof payload.id === 'string'
          ? payload.id
          : undefined;

    // Extract content: handle both text (string) and multimodal (array) formats
    const choiceContent = payload.output?.choices?.[0]?.message?.content;
    let chunkText: string | undefined;
    if (typeof choiceContent === 'string' && choiceContent.length > 0) {
      // Text endpoint: content is string
      chunkText = choiceContent;
    } else if (Array.isArray(choiceContent) && choiceContent.length > 0) {
      // Multimodal endpoint: content is array [{text: "..."}]
      const textItem = choiceContent.find(
        (item): item is { text: string } =>
          isRecord(item) &&
          typeof (item as { text?: string }).text === 'string' &&
          (item as { text: string }).text.length > 0
      );
      chunkText = textItem?.text;
    }

    // Fallback: OpenAI-compatible formats
    if (!chunkText) {
      const compatDeltaContent = payload.choices?.[0]?.delta?.content;
      const compatMessageContent = payload.choices?.[0]?.message?.content;
      const outputText = payload.output?.text;
      chunkText =
        typeof outputText === 'string'
          ? outputText
          : typeof compatDeltaContent === 'string'
            ? compatDeltaContent
            : typeof compatMessageContent === 'string'
              ? compatMessageContent
              : undefined;
    }

    // Extract reasoning_content
    const reasoning = resolveReasoningFromPayload(payload);

    if (!chunkText) {
      // No text delta, but may have reasoning or usage
      return {
        model:
          typeof payload.model === 'string' ? payload.model : undefined,
        reasoning,
        usage: payload.usage ? mapDashScopeUsage(payload.usage) : undefined,
        completion,
        providerRequestId,
      };
    }

    // Incremental content accumulation
    const newChunk = chunkText.startsWith(currentContent)
      ? chunkText.slice(currentContent.length)
      : chunkText;

    return {
      chunkText: newChunk,
      reasoning,
      model:
        typeof payload.model === 'string' ? payload.model : undefined,
      usage: payload.usage ? mapDashScopeUsage(payload.usage) : undefined,
      completion,
      providerRequestId,
    };
  } catch {
    return null;
  }
};
