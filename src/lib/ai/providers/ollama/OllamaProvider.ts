// Ollama provider implementation for structured interview answers.
// Supports reasoning/thinking content extraction for models like DeepSeek R1.
import type { Logger } from 'lib/logger/Logger';
import type { AuthModelCapabilities } from 'shared/auth/types';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AiStructuredOutputLevel } from 'shared/providers/types';
import type { AiProviderTransport } from '../../AiProvider';
import {
  buildAiGenerationIntentDiagnostics,
  createAiGenerationCapabilityError,
  extractAiGenerationIntent,
  resolveAiProviderGenerationIntent,
} from '../../aiGenerationIntent';
import type {
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
  AiUsage,
} from '../../types';
import { requireProviderTextResult } from '../../providerTransportResultValidation';
import {
  type ProviderProtocolPlan,
  logProviderProtocolPlan,
  resolveProviderProtocolPlan,
} from '../providerProtocolPlanner';
import { createProviderReasoningStrategy } from '../stream/providerReasoningStrategy';
import { normalizeProviderCompletion } from '../stream/providerCompletion';
import { runRawTextStream } from '../stream/rawTextStreamRunner';
import { buildOllamaChatMessages } from './ollamaChatBuilder';
import {
  buildOllamaChatRequestBody,
  buildOllamaChatRequestUrl,
} from './ollamaChatRequest';
import { readOllamaChatResponsePayload } from './ollamaChatResponse';
import type { OllamaChatRequest, OllamaChatResponse } from './ollamaChatTypes';
import {
  createOllamaError,
  readOllamaErrorMessage,
  readOllamaJsonResponse,
} from './ollamaProvider.io';

export type OllamaProviderConfig = {
  baseUrl: string;
  model: string;
  apiKey?: string;
  /** 当前 Ollama Provider 的模型能力目录。 */
  modelCapabilities?: AuthModelCapabilities;
  logger?: Logger;
  signalProvider?: () => AbortSignal | undefined;
};

/** Ollama 完成诊断；只记录结束原因和 token 数，不包含请求或响应正文。 */
type OllamaCompletionDiagnostics = {
  /** 是否收到供应商最终帧。 */
  done: true;
  /** 供应商结束原因，例如 stop 或 length。 */
  doneReason?: string;
  /** Ollama 实际处理的输入 token 数。 */
  promptTokenCount?: number;
  /** Ollama 实际生成的输出 token 数。 */
  outputTokenCount?: number;
};

/** Ollama 完成帧携带的 token 计数，用于映射到统一 Provider 用量契约。 */
type OllamaTokenUsagePayload = Pick<
  OllamaChatResponse,
  'prompt_eval_count' | 'eval_count'
>;

const mapOllamaUsage = (
  /** Ollama 返回的输入和输出 token 数。 */
  payload: OllamaTokenUsagePayload
): AiUsage | undefined => {
  const inputQuantity =
    typeof payload.prompt_eval_count === 'number' &&
    Number.isFinite(payload.prompt_eval_count)
      ? payload.prompt_eval_count
      : undefined;
  const outputQuantity =
    typeof payload.eval_count === 'number' &&
    Number.isFinite(payload.eval_count)
      ? payload.eval_count
      : undefined;
  if (inputQuantity === undefined && outputQuantity === undefined) {
    return undefined;
  }
  return {
    unit: 'token',
    quantity: (inputQuantity ?? 0) + (outputQuantity ?? 0),
    ...(inputQuantity !== undefined ? { inputQuantity } : {}),
    ...(outputQuantity !== undefined ? { outputQuantity } : {}),
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const resolveOllamaStructuredOutputMode = (
  /** 已完成能力降级的 Ollama 请求体。 */
  body: Pick<OllamaChatRequest, 'format'>
): AiStructuredOutputLevel => {
  if (body.format && typeof body.format === 'object') {
    return 'json_schema';
  }
  if (body.format === 'json') {
    return 'json_object';
  }
  return 'prompt_only';
};

const resolveOllamaGeneration = (
  /** 中文：当前任务已经冻结的公共 Provider 请求。 */
  request: AiProviderRequest,
  /** 中文：当前 Ollama 模型的统一能力 Profile。 */
  capabilityProfile: ReturnType<typeof resolveModelCapabilityProfile>
) => {
  const resolution = resolveAiProviderGenerationIntent({
    request,
    capabilityProfile,
    requireStructuredOutput: Boolean(request.outputJsonSchema),
  }).resolution;
  if (resolution.error) {
    throw createAiGenerationCapabilityError(resolution.error);
  }
  return resolution;
};

const attachOllamaRequestDebug = (
  /** Provider 原始错误。 */
  error: unknown,
  /** 当前请求实际采用的安全能力诊断。 */
  requestDebug: Record<string, unknown>
): unknown => {
  if (error && typeof error === 'object') {
    const target = error as Record<string, unknown>;
    if (target.streamDebug === undefined) {
      target.streamDebug = requestDebug;
    }
  }
  return error;
};

/**
 * Ollama local provider backed by the HTTP chat endpoint.
 */
export class OllamaAiProvider implements AiProviderTransport {
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly apiKey?: string;
  private readonly logger?: Logger;
  private readonly signalProvider?: () => AbortSignal | undefined;
  private readonly reasoningStrategy: ReturnType<
    typeof createProviderReasoningStrategy
  >;
  private readonly protocolPlan: ProviderProtocolPlan;
  /** 中文：当前模型能力快照，供每次请求裁剪公共生成意图。 */
  private readonly capabilityProfile: ReturnType<
    typeof resolveModelCapabilityProfile
  >;

  constructor(config: OllamaProviderConfig) {
    this.baseUrl = config.baseUrl;
    this.model = config.model;
    this.apiKey = config.apiKey;
    this.logger = config.logger;
    this.signalProvider = config.signalProvider;
    const protocolPlan = resolveProviderProtocolPlan({
      providerId: 'ollama',
    });
    this.protocolPlan = protocolPlan;
    this.capabilityProfile = resolveModelCapabilityProfile({
      providerId: 'ollama',
      model: this.model,
      modelCapabilities: config.modelCapabilities,
    });
    logProviderProtocolPlan(
      this.logger,
      {
        providerId: 'ollama',
      },
      protocolPlan
    );
    this.reasoningStrategy = createProviderReasoningStrategy(
      protocolPlan.reasoning
    );
  }

  public async generate(
    /** 当前任务已经组装完成的 Ollama Chat 请求。 */
    request: AiProviderRequest
  ): Promise<AiProviderTransportResult> {
    const messages = await buildOllamaChatMessages(request);
    const generationResolution = resolveOllamaGeneration(
      request,
      this.capabilityProfile
    );
    const effectiveIntent = generationResolution.effective;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    const requestBody = buildOllamaChatRequestBody(
      this.model,
      messages,
      false,
      effectiveIntent.reasoning,
      effectiveIntent.resourcePolicy,
      effectiveIntent.outputJsonSchema,
      this.capabilityProfile.output.structuredOutputLevel ?? 'prompt_only',
      effectiveIntent.sampling,
      this.capabilityProfile.reasoning
    );
    const requestUrl = buildOllamaChatRequestUrl(
      this.baseUrl,
      request.egressAuth?.query
    );
    const requestDebug = {
      providerId: 'ollama',
      model: this.model,
      endpoint: requestUrl,
      structuredOutputMode: resolveOllamaStructuredOutputMode(requestBody),
      generationIntent: buildAiGenerationIntentDiagnostics({
        requested: extractAiGenerationIntent(request),
        resolution: generationResolution,
        providerRequestBody: requestBody,
        capabilitySource: this.capabilityProfile.capabilitySource,
      }),
    };
    try {
      const response = await fetch(requestUrl, {
        method: 'POST',
        headers: {
          ...headers,
          ...(request.egressAuth?.headers ?? {}),
        },
        body: JSON.stringify(requestBody),
        signal: this.signalProvider?.(),
      });

      if (!response.ok) {
        const message = await readOllamaErrorMessage(response);
        throw createOllamaError(response.status, message);
      }

      const payload = await readOllamaJsonResponse(response);
      const extracted = readOllamaChatResponsePayload(payload);
      const rawText = extracted?.content ?? '';
      const reasoning =
        extracted?.reasoning ??
        this.reasoningStrategy.read(payload as Record<string, unknown>);
      const usage = mapOllamaUsage(payload);
      return requireProviderTextResult({
        rawText,
        ...(reasoning ? { reasoning } : {}),
        ...(extracted?.model ? { model: extracted.model } : {}),
        ...(typeof payload.request_id === 'string'
          ? { providerRequestId: payload.request_id }
          : typeof payload.id === 'string'
            ? { providerRequestId: payload.id }
            : {}),
        completion: { state: 'completed' },
        ...(usage ? { usage } : {}),
        provider: { id: 'ollama', displayName: 'Ollama' },
        _streamDebug: requestDebug,
      });
    } catch (error) {
      throw attachOllamaRequestDebug(error, requestDebug);
    }
  }

  public async generateStream(
    request: AiProviderRequest,
    onDelta: (delta: AiRawResultDelta) => void
  ): Promise<AiProviderTransportResult> {
    const messages = await buildOllamaChatMessages(request);
    const generationResolution = resolveOllamaGeneration(
      request,
      this.capabilityProfile
    );
    const effectiveIntent = generationResolution.effective;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    const requestBody = buildOllamaChatRequestBody(
      this.model,
      messages,
      true,
      effectiveIntent.reasoning,
      effectiveIntent.resourcePolicy,
      effectiveIntent.outputJsonSchema,
      this.capabilityProfile.output.structuredOutputLevel ?? 'prompt_only',
      effectiveIntent.sampling,
      this.capabilityProfile.reasoning
    );
    const requestUrl = buildOllamaChatRequestUrl(
      this.baseUrl,
      request.egressAuth?.query
    );
    const requestDebug = {
      providerId: 'ollama',
      model: this.model,
      endpoint: requestUrl,
      structuredOutputMode: resolveOllamaStructuredOutputMode(requestBody),
      generationIntent: buildAiGenerationIntentDiagnostics({
        requested: extractAiGenerationIntent(request),
        resolution: generationResolution,
        providerRequestBody: requestBody,
        capabilitySource: this.capabilityProfile.capabilitySource,
      }),
    };
    let response: Response;
    try {
      response = await fetch(requestUrl, {
        method: 'POST',
        headers: {
          ...headers,
          ...(request.egressAuth?.headers ?? {}),
        },
        body: JSON.stringify(requestBody),
        signal: this.signalProvider?.(),
      });
      if (!response.ok) {
        const message = await readOllamaErrorMessage(response);
        throw createOllamaError(response.status, message);
      }
      if (!response.body) {
        throw new Error('Ollama stream response body is missing.');
      }
    } catch (error) {
      throw attachOllamaRequestDebug(error, requestDebug);
    }

    // 跟踪 reasoning，保证流式增量和最终结果使用同一套累计值。
    let accumulatedReasoning = '';
    // Ollama 部分模型把 thinking 作为累计值返回，需要在 Provider 边界还原为增量。
    let previousReasoningChunk = '';
    let completion: OllamaCompletionDiagnostics | undefined;
    let providerRequestId: string | undefined;
    let hasLoggedReasoning = false;
    const logReasoningOnce = (source: 'delta' | 'message') => {
      if (hasLoggedReasoning) {
        return;
      }
      hasLoggedReasoning = true;
      this.logger?.debug('ai.provider.reasoning', {
        providerId: 'ollama',
        providerLabel: 'Ollama',
        reasoningApplied: true,
        reasoningSource: source,
      });
    };

    let observedContent = '';
    let streamResult: Awaited<ReturnType<typeof runRawTextStream>>;
    try {
      streamResult = await runRawTextStream({
        body: response.body,
        onDelta: ({ text, reasoning: reasoningDelta }) => {
          observedContent += text;
          if (reasoningDelta) {
            accumulatedReasoning = reasoningDelta;
          }
          onDelta({ text, reasoning: accumulatedReasoning || undefined });
        },
        parseLine: rawLine => {
          const line = rawLine.trim();
          if (!line) {
            return null;
          }
          try {
            const payload = JSON.parse(line) as OllamaChatResponse;
            if (payload.error) {
              throw createOllamaError(502, payload.error);
            }
            if (!providerRequestId) {
              providerRequestId =
                typeof payload.request_id === 'string'
                  ? payload.request_id
                  : typeof payload.id === 'string'
                    ? payload.id
                    : undefined;
            }
            if (payload.done === true) {
              completion = {
                done: true,
                ...(typeof payload.done_reason === 'string'
                  ? { doneReason: payload.done_reason }
                  : {}),
                ...(typeof payload.prompt_eval_count === 'number'
                  ? { promptTokenCount: payload.prompt_eval_count }
                  : {}),
                ...(typeof payload.eval_count === 'number'
                  ? { outputTokenCount: payload.eval_count }
                  : {}),
              };
            }
            // 从当前供应商帧提取 reasoning。
            const messageReasoning =
              typeof payload.message?.reasoning_content === 'string'
                ? payload.message.reasoning_content
                : undefined;
            const messageThinking =
              typeof payload.message?.thinking === 'string'
                ? payload.message.thinking
                : undefined;
            const payloadReasoning = this.reasoningStrategy.read(
              payload as Record<string, unknown>
            );
            const reasoningChunk =
              messageReasoning ?? messageThinking ?? payloadReasoning;
            if (reasoningChunk) {
              logReasoningOnce('delta');
            }
            const reasoningDelta = reasoningChunk
              ? reasoningChunk.startsWith(previousReasoningChunk)
                ? reasoningChunk.slice(previousReasoningChunk.length)
                : reasoningChunk
              : undefined;
            if (reasoningChunk) {
              previousReasoningChunk = reasoningChunk;
            }
            return {
              model: payload.model,
              chunkText: payload.message?.content ?? undefined,
              reasoning: reasoningDelta,
            };
          } catch (error) {
            if (error instanceof Error && error.name === 'OllamaApiError') {
              throw error;
            }
            return null;
          }
        },
        parseFallback: fullText => {
          try {
            const payload = JSON.parse(fullText) as unknown;
            const extracted = readOllamaChatResponsePayload(payload);
            if (!extracted?.content) {
              return null;
            }
            // Use extracted.reasoning which correctly checks message.reasoning_content
            // Fallback to reasoningStrategy.read only if extracted doesn't have it
            const finalReasoning =
              extracted.reasoning ??
              (isRecord(payload)
                ? this.reasoningStrategy.read(payload)
                : undefined);
            if (finalReasoning) {
              logReasoningOnce('message');
            }
            return {
              chunkText: extracted.content,
              model: extracted.model,
              reasoning: finalReasoning,
            };
          } catch (_error) {
            return null;
          }
        },
      });
    } catch (error) {
      throw attachOllamaRequestDebug(error, {
        ...requestDebug,
        accumulatedContent: observedContent,
      });
    }

    const { content, model, reasoning } = streamResult;
    const usage = completion
      ? mapOllamaUsage({
          prompt_eval_count: completion.promptTokenCount,
          eval_count: completion.outputTokenCount,
        })
      : undefined;
    const completionState =
      normalizeProviderCompletion(
        completion?.doneReason,
        completion?.done === true
      ) ?? streamResult.completion;

    return requireProviderTextResult({
      rawText: content,
      ...(reasoning ? { reasoning } : {}),
      ...(model ? { model } : {}),
      ...(providerRequestId ? { providerRequestId } : {}),
      ...(usage ? { usage } : {}),
      ...(completionState ? { completion: completionState } : {}),
      provider: { id: 'ollama', displayName: 'Ollama' },
      _streamDebug: {
        ...requestDebug,
      },
    });
  }
}
