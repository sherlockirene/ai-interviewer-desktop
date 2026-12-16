import type { AuthModelCapabilities } from 'shared/auth/types';
// DashScope Native 协议的统一 Provider transport 实现。
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AiStructuredOutputLevel } from 'shared/providers/types';
import type { Logger } from '../../../logger/Logger';
import type { AiProviderTransport } from '../../AiProvider';
import {
  buildAiGenerationIntentDiagnostics,
  createAiGenerationCapabilityError,
  extractAiGenerationIntent,
  resolveAiProviderGenerationIntent,
  type AiGenerationIntentDiagnostics,
} from '../../aiGenerationIntent';
import { requireProviderTextResult } from '../../providerTransportResultValidation';
import type {
  AiMessage,
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
  AiUsage,
} from '../../types';
import { runRawTextStream } from '../stream/rawTextStreamRunner';
import { buildDashScopeRequest } from './buildDashScopeRequest';
import {
  createDashScopeApiError,
  parseDashScopeSseLine,
  resolveContentFromPayload,
  resolveDashScopeHeaders,
  resolveDashScopeRequestUrl,
  resolveReasoningFromPayload,
} from './dashScopeShared';
import { mapDashScopeUsage } from './readDashScopeUsage';
import type { DashScopeResponse } from './types';

export type DashScopeNativeProviderConfig = {
  /** DashScope API Key 或服务端空凭据。 */
  apiKey: string;
  /** 当前使用的模型。 */
  model: string;
  /** DashScope Native 基础 URL。 */
  baseUrl: string;
  /** Provider 默认温度。 */
  temperature: number;
  /** 业务 Provider 稳定标识。 */
  providerId: string;
  /** Provider 展示名称。 */
  displayName: string;
  /** 当前模型能力目录。 */
  modelCapabilities?: AuthModelCapabilities;
  /** 调试日志器。 */
  logger?: Logger;
  /** 获取当前请求取消信号。 */
  signalProvider?: () => AbortSignal | undefined;
};

/** DashScope 流结束诊断时间线中的单条记录。 */
type StreamProbeTimelineEntry = {
  /** 诊断边界。 */
  boundary: 'provider.raw_sse';
  /** Provider 稳定标识。 */
  providerId: string;
  /** 当前模型。 */
  model: string;
  /** 流事件序号。 */
  index: number;
  /** 相对请求开始的耗时。 */
  elapsedMs: number;
  /** 当前协议 chunk 长度。 */
  chunkLength?: number;
  /** 当前累计文本长度。 */
  accumulatedLength?: number;
  /** 当前累计 reasoning 长度。 */
  reasoningLength: number;
  /** 是否收到 Provider 用量。 */
  hasUsage?: boolean;
};

const MULTI_CHUNK_TRIGGER = '[使用多chunk]';
const MULTI_CHUNK_DEV_DELTA_DELAY_MS = 30;

const resolveDashScopeStructuredOutputMode = (
  /** 已完成能力协商的 DashScope parameters。 */
  parameters?: Record<string, unknown>
): AiStructuredOutputLevel => {
  const responseFormat = parameters?.response_format;
  if (!responseFormat || typeof responseFormat !== 'object') {
    return 'prompt_only';
  }
  const type = (responseFormat as { type?: unknown }).type;
  if (type === 'json_schema') return 'json_schema';
  if (type === 'json_object') return 'json_object';
  return 'prompt_only';
};

const attachDashScopeRequestDebug = (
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

const isDevMode = (): boolean => {
  try {
    return process.env.NODE_ENV === 'development';
  } catch {
    return false;
  }
};

const shouldLogStreamProbe = (index: number): boolean =>
  index <= 5 || index % 25 === 0;

const requestIncludesMultiChunkTrigger = (
  /** 待检查的统一 Provider 请求。 */
  request: AiProviderRequest
): boolean => {
  const candidates = [
    request.prompt,
    request.envelope?.userQuestion,
    request.envelope?.renderedPrompt,
    ...(request.envelope?.normalizedMessages.map(message => {
      if (typeof message.content === 'string') {
        return message.content;
      }
      return '';
    }) ?? []),
  ];
  return candidates.some(value => value?.includes(MULTI_CHUNK_TRIGGER));
};

const resolveDashScopeGeneration = (
  /** 中文：当前任务已经冻结的公共 Provider 请求。 */
  request: AiProviderRequest,
  /** 中文：当前 DashScope 模型的统一能力 Profile。 */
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

export const createDashScopeNativeProvider = (
  config: DashScopeNativeProviderConfig
): AiProviderTransport => {
  const capabilityProfile = resolveModelCapabilityProfile({
    providerId: config.providerId,
    model: config.model,
    modelCapabilities: config.modelCapabilities,
  });
  let lastRequestDebug: {
    /** 最近一次发送的脱敏请求体。 */
    body: Record<string, unknown>;
    /** 最近一次请求 endpoint。 */
    endpoint: string;
    /** 最近一次请求实际采用的结构化输出等级。 */
    structuredOutputMode: AiStructuredOutputLevel;
    /** 中文：本次公共生成意图到协议参数的安全诊断。 */
    generationIntent?: AiGenerationIntentDiagnostics;
  } | null = null;

  const log = (message: string, meta?: Record<string, unknown>) => {
    config.logger?.debug(`[DashScopeNative] ${message}`, meta);
  };

  const executeRequest = async (
    /** 已由任务层组装的 Provider 请求。 */
    request: AiProviderRequest,
    /** 是否使用流式协议。 */
    stream: boolean
  ): Promise<Response> => {
    const { prompt, envelope } = request;
    const generationResolution = resolveDashScopeGeneration(
      request,
      capabilityProfile
    );
    const effectiveIntent = generationResolution.effective;
    /** 中文：未知或不支持温度的模型不发送 Provider 默认采样参数。 */
    const defaultTemperature =
      capabilityProfile.generation.temperature.state === 'supported'
        ? config.temperature
        : undefined;
    const messages: AiMessage[] = envelope?.normalizedMessages ?? [
      { role: 'user', content: prompt ?? '' },
    ];
    const effectiveReasoning =
      effectiveIntent.reasoning ??
      (capabilityProfile.reasoning.state === 'supported' ||
      capabilityProfile.reasoning.state === 'fixed'
        ? { enabled: capabilityProfile.reasoning.defaultEnabled ?? false }
        : undefined);
    const requestBody = await buildDashScopeRequest(
      messages,
      config.model,
      {
        ...(effectiveIntent.sampling?.temperature !== undefined
          ? { temperature: effectiveIntent.sampling.temperature }
          : defaultTemperature !== undefined
            ? { temperature: defaultTemperature }
            : {}),
        ...(effectiveIntent.sampling?.topP !== undefined
          ? { top_p: effectiveIntent.sampling.topP }
          : {}),
        ...(effectiveIntent.sampling?.stop?.length
          ? { stop: effectiveIntent.sampling.stop }
          : {}),
        ...(effectiveReasoning ? { reasoning: effectiveReasoning } : {}),
        ...(stream ? { incremental_output: true } : {}),
      },
      config.modelCapabilities,
      effectiveIntent.outputJsonSchema,
      capabilityProfile.output.structuredOutputLevel ?? 'prompt_only',
      effectiveIntent.resourcePolicy,
      capabilityProfile
    );

    const body: Record<string, unknown> = {
      input: requestBody.input,
      model: requestBody.model,
      parameters: requestBody.parameters ?? {},
    };

    const requestDebug = {
      body,
      endpoint:
        requestBody.endpoint ?? '/services/aigc/text-generation/generation',
      structuredOutputMode: resolveDashScopeStructuredOutputMode(
        requestBody.parameters
      ),
      generationIntent: buildAiGenerationIntentDiagnostics({
        requested: extractAiGenerationIntent(request),
        resolution: generationResolution,
        providerRequestBody: body,
        capabilitySource: capabilityProfile.capabilitySource,
      }),
    };
    lastRequestDebug = requestDebug;

    const headers = resolveDashScopeHeaders({
      apiKey: config.apiKey,
      egressHeaders: request.egressAuth?.headers,
    });
    if (stream) {
      headers['X-DashScope-SSE'] = 'enable';
    }

    try {
      const response = await fetch(
        resolveDashScopeRequestUrl(
          config.baseUrl,
          requestBody.endpoint,
          request.egressAuth?.query
        ),
        {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: config.signalProvider?.(),
        }
      );
      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        log('API error:', { status: response.status, errorText });
        throw createDashScopeApiError(response.status, errorText);
      }
      return response;
    } catch (error) {
      throw attachDashScopeRequestDebug(error, requestDebug);
    }
  };

  const generate = async (
    /** 当前任务已经组装完成的 DashScope Native 请求。 */
    request: AiProviderRequest
  ): Promise<AiProviderTransportResult> => {
    const response = await executeRequest(request, false);
    const responseData = (await response.json()) as DashScopeResponse & {
      choices?: Array<{ message?: { content?: unknown } }>;
      usage?: unknown;
      id?: unknown;
    };
    const content = resolveContentFromPayload(responseData) ?? '';
    const reasoning = resolveReasoningFromPayload(responseData);
    const usage: AiUsage | undefined = responseData.usage
      ? mapDashScopeUsage(responseData.usage)
      : undefined;
    return requireProviderTextResult(
      {
        rawText: content,
        ...(reasoning ? { reasoning } : {}),
        model: config.model,
        providerRequestId:
          responseData.request_id ??
          (typeof responseData.id === 'string' ? responseData.id : undefined),
        completion: { state: 'completed' },
        ...(usage ? { usage } : {}),
        provider: { id: config.providerId, displayName: config.displayName },
        _streamDebug: {
          structuredOutputMode:
            lastRequestDebug?.structuredOutputMode ?? 'prompt_only',
          generationIntent: lastRequestDebug?.generationIntent,
        },
      },
      { emptyMessage: 'DashScope response did not include choices.' }
    );
  };

  const generateStream = async (
    request: AiProviderRequest,
    onDelta: (delta: AiRawResultDelta) => void
  ): Promise<AiProviderTransportResult> => {
    const response = await executeRequest(request, true);
    if (!response.body) {
      throw new Error('DashScope stream response body is missing.');
    }

    let currentContent = '';
    let providerRequestId: string | undefined;
    let lastUsage: AiUsage | undefined;
    let lastModel: string | undefined;
    let lastCompletion: Awaited<
      ReturnType<typeof runRawTextStream>
    >['completion'];
    const streamEvents: Array<{
      index: number;
      raw: string;
      parsed?: { content?: unknown; reasoning?: string };
    }> = [];
    let eventIndex = 0;
    const probeEnabled =
      isDevMode() && requestIncludesMultiChunkTrigger(request);
    const probeStartedAt = Date.now();
    const streamProbeTimeline: StreamProbeTimelineEntry[] = [];

    let streamResult: Awaited<ReturnType<typeof runRawTextStream>>;
    try {
      streamResult = await runRawTextStream({
        body: response.body,
        onDelta,
        deltaDelayMs: probeEnabled ? MULTI_CHUNK_DEV_DELTA_DELAY_MS : undefined,
        parseLine: rawLine => {
          const parsed = parseDashScopeSseLine(rawLine, currentContent);
          if (!parsed) return null;
          eventIndex += 1;

          streamEvents.push({
            index: eventIndex,
            raw: rawLine,
            parsed:
              parsed.chunkText !== undefined || parsed.reasoning !== undefined
                ? { content: parsed.chunkText, reasoning: parsed.reasoning }
                : undefined,
          });

          if (parsed.chunkText && parsed.chunkText.length > 0) {
            currentContent += parsed.chunkText;
          }

          if (!providerRequestId) {
            const raw = rawLine.trim();
            if (raw.startsWith('data:')) {
              try {
                const p = JSON.parse(raw.slice(5));
                if (typeof p.request_id === 'string')
                  providerRequestId = p.request_id;
                else if (typeof p.id === 'string') providerRequestId = p.id;
              } catch {
                // skip malformed debug extraction
              }
            }
          }
          if (parsed.providerRequestId && !providerRequestId) {
            providerRequestId = parsed.providerRequestId;
          }

          if (parsed.model) lastModel = parsed.model;
          if (parsed.usage) lastUsage = parsed.usage;
          if (parsed.completion) lastCompletion = parsed.completion;
          if (probeEnabled && shouldLogStreamProbe(eventIndex)) {
            streamProbeTimeline.push({
              boundary: 'provider.raw_sse',
              providerId: config.providerId,
              model: config.model,
              index: eventIndex,
              elapsedMs: Date.now() - probeStartedAt,
              chunkLength: parsed.chunkText?.length ?? 0,
              reasoningLength: parsed.reasoning?.length ?? 0,
              hasUsage: Boolean(parsed.usage),
            });
          }

          return {
            chunkText: parsed.chunkText,
            reasoning: parsed.reasoning,
            model: parsed.model,
            usage: parsed.usage,
            providerRequestId: parsed.providerRequestId,
            completion: parsed.completion,
          };
        },
        parseFallback: fullText => {
          const trimmed = fullText.trim();
          if (!trimmed.startsWith('{')) {
            return null;
          }
          try {
            const payload = JSON.parse(trimmed) as DashScopeResponse & {
              choices?: Array<{ message?: { content?: unknown } }>;
              id?: unknown;
            };
            if (payload.request_id) {
              providerRequestId = payload.request_id;
            }
            if (!providerRequestId && typeof payload.id === 'string') {
              providerRequestId = payload.id;
            }
            const content = resolveContentFromPayload(payload);
            if (!content) {
              return null;
            }
            return {
              chunkText: content,
              reasoning: resolveReasoningFromPayload(payload),
              usage: payload.usage
                ? mapDashScopeUsage(payload.usage)
                : undefined,
              providerRequestId,
              completion: { state: 'completed' },
            };
          } catch {
            return null;
          }
        },
      });
    } catch (error) {
      throw attachDashScopeRequestDebug(error, {
        ...(lastRequestDebug ?? {
          body: {},
          endpoint: '',
          structuredOutputMode: 'prompt_only',
        }),
        providerId: config.providerId,
        model: config.model,
        providerRequestId,
        accumulatedContent: currentContent,
        streamEvents,
      });
    }

    // 流式诊断必须在任何业务解析之前形成，避免空流或解析异常丢失原始响应。
    const streamDebug = {
      providerId: config.providerId,
      model: config.model,
      endpoint: lastRequestDebug?.endpoint ?? '',
      rawRequest: lastRequestDebug?.body ?? {},
      // 记录协议层实际采用的结构化输出能力，区分 Schema、JSON 对象和提示词约束。
      structuredOutputMode:
        lastRequestDebug?.structuredOutputMode ?? 'prompt_only',
      generationIntent: lastRequestDebug?.generationIntent,
      // Provider 请求标识用于把本地流诊断关联到 DashScope 服务端日志。
      providerRequestId,
      streamEvents,
      accumulatedContent: streamResult.content,
      reasoning: streamResult.reasoning ?? '',
      tokenUsage: lastUsage
        ? { input: lastUsage.inputQuantity, output: lastUsage.outputQuantity }
        : undefined,
      streamProbeTimeline,
    };

    return requireProviderTextResult(
      {
        rawText: streamResult.content,
        ...(streamResult.reasoning
          ? { reasoning: streamResult.reasoning }
          : {}),
        model: lastModel ?? config.model,
        providerRequestId,
        completion: lastCompletion ?? streamResult.completion,
        usage: lastUsage,
        provider: { id: config.providerId, displayName: config.displayName },
        _streamDebug: streamDebug,
      },
      { emptyMessage: 'DashScope stream response did not include content.' }
    );
  };

  return {
    generate,
    generateStream,
  };
};
