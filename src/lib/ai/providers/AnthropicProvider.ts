// Anthropic Claude provider for structured interview answers.
import type { AuthModelCapabilities } from 'shared/auth/types';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AiStructuredOutputLevel } from 'shared/providers/types';
import type { AiProviderTransport } from '../AiProvider';
import { prepareStructuredOutputMessages } from '../structuredOutput/renderJsonSchemaInstruction';
import type {
  AiGenerationIntent,
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
  AiProviderCompletion,
  AiUsage,
} from '../types';
import {
  buildAiGenerationIntentDiagnostics,
  createAiGenerationCapabilityError,
  extractAiGenerationIntent,
  resolveAiProviderGenerationIntent,
} from '../aiGenerationIntent';
import type { AiGenerationIntentDiagnostics } from '../aiGenerationIntent';
import { requireProviderTextResult } from '../providerTransportResultValidation';
import { normalizeProviderCompletion } from './stream/providerCompletion';
import { runRawTextStream } from './stream/rawTextStreamRunner';

export type AnthropicProviderConfig = {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  /** 当前 Claude Provider 的模型能力目录。 */
  modelCapabilities?: AuthModelCapabilities;
  signalProvider?: () => AbortSignal | undefined;
};

type AnthropicMessageResponse = {
  /** Anthropic 返回的消息 id。 */
  id?: string;
  /** Anthropic 返回的模型标识。 */
  model?: string;
  /** 文本或思考内容块列表。 */
  content?: Array<{
    /** 内容块类型，例如 text。 */
    type?: string;
    /** 文本内容。 */
    text?: string;
    /** 思考内容块的文本。 */
    thinking?: string;
  }>;
  /** Anthropic 同步响应中的 token 用量。 */
  usage?: {
    /** 输入 token 数。 */
    input_tokens?: number;
    /** 输出 token 数。 */
    output_tokens?: number;
  };
};

const DEFAULT_MODEL = 'claude-3-5-sonnet-20240620';
const DEFAULT_BASE_URL = 'https://api.anthropic.com/v1';
const DEFAULT_MAX_TOKENS = 1024;
const DEFAULT_TEMPERATURE = 0.2;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const createAnthropicError = (status: number, message: string): Error => {
  const error = new Error(message);
  error.name = 'AnthropicApiError';
  (error as { status?: number }).status = status;
  return error;
};

/** 中文：Claude 请求的安全诊断；不包含 Prompt、密钥或完整请求体。 */
type AnthropicRequestDebug = {
  /** 中文：Provider 稳定标识。 */
  providerId: 'claude';
  /** 中文：本次冻结 Route 使用的模型。 */
  model: string;
  /** 中文：Claude Messages API 请求地址。 */
  endpoint: string;
  /** 中文：通用生成意图到 Claude 协议的安全摘要。 */
  generationIntent: AiGenerationIntentDiagnostics;
};

/** 中文：保留 Provider 请求诊断，同时不改变原始错误类型。 */
const attachAnthropicRequestDebug = (
  /** 中文：Provider 原始错误。 */
  error: unknown,
  /** 中文：本次请求的安全诊断。 */
  requestDebug: AnthropicRequestDebug
): unknown => {
  if (error && typeof error === 'object') {
    const target = error as Record<string, unknown>;
    if (target.streamDebug === undefined) {
      target.streamDebug = requestDebug;
    }
  }
  return error;
};

const readErrorMessage = async (response: Response): Promise<string> => {
  try {
    const payload = (await response.json()) as unknown;
    if (isRecord(payload)) {
      return JSON.stringify(payload);
    }
  } catch (_error) {
    // Ignore parse failure and fallback to text.
  }
  const text = await response.text();
  return text || 'Claude request failed.';
};

const mapAnthropicUsage = (usage: {
  input_tokens?: number;
  output_tokens?: number;
}): AiUsage => {
  const inputQuantity =
    typeof usage.input_tokens === 'number' ? usage.input_tokens : undefined;
  const outputQuantity =
    typeof usage.output_tokens === 'number' ? usage.output_tokens : undefined;
  return {
    unit: 'token',
    ...(inputQuantity !== undefined ? { inputQuantity } : {}),
    ...(outputQuantity !== undefined ? { outputQuantity } : {}),
    ...(inputQuantity !== undefined || outputQuantity !== undefined
      ? { quantity: (inputQuantity ?? 0) + (outputQuantity ?? 0) }
      : {}),
    rawUsagePayload: usage,
  };
};

type AnthropicStreamLineResult = {
  /** Anthropic text_delta 对应的统一正文增量。 */
  chunkText?: string;
  /** Anthropic thinking_delta 对应的统一 reasoning 增量。 */
  reasoning?: string;
  /** message_start 中返回的模型名称。 */
  model?: string;
  /** message_start/message_delta 聚合后的 token 用量。 */
  usage?: AiUsage;
  /** message_start 返回的 Anthropic 消息 ID。 */
  providerRequestId?: string;
  /** Anthropic message_delta/message_stop 映射后的完成状态。 */
  completion?: AiProviderCompletion;
};

/**
 * 创建 Anthropic SSE 解析器。
 * Anthropic 的 usage 分散在 message_start/message_delta 两个事件，
 * 因此在解析器内部保留已看到的输入和输出 token，向公共流式 runner 提供完整快照。
 */
const createAnthropicStreamParser = () => {
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;
  let completion: AiProviderCompletion | undefined;

  return (line: string): AnthropicStreamLineResult | null => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) {
      return null;
    }
    const rawData = trimmed.startsWith('data: ')
      ? trimmed.slice(6)
      : trimmed.slice(5);
    if (!rawData || rawData === '[DONE]') {
      return null;
    }

    let payload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawData) as unknown;
      if (!isRecord(parsed)) return null;
      payload = parsed;
    } catch {
      return null;
    }

    const type = typeof payload.type === 'string' ? payload.type : '';
    const message = isRecord(payload.message) ? payload.message : undefined;
    const delta = isRecord(payload.delta) ? payload.delta : undefined;
    const usage = isRecord(payload.usage) ? payload.usage : undefined;

    if (type === 'message_start' && message) {
      const messageUsage = isRecord(message.usage) ? message.usage : undefined;
      if (messageUsage && typeof messageUsage.input_tokens === 'number') {
        inputTokens = messageUsage.input_tokens;
      }
      if (messageUsage && typeof messageUsage.output_tokens === 'number') {
        outputTokens = messageUsage.output_tokens;
      }
    }
    if (usage && typeof usage.input_tokens === 'number') {
      inputTokens = usage.input_tokens;
    }
    if (usage && typeof usage.output_tokens === 'number') {
      outputTokens = usage.output_tokens;
    }

    const result: AnthropicStreamLineResult = {
      ...(typeof message?.model === 'string' ? { model: message.model } : {}),
      ...(typeof message?.id === 'string'
        ? { providerRequestId: message.id }
        : {}),
    };
    if (type === 'message_delta' && delta) {
      completion = normalizeProviderCompletion(delta.stop_reason) ?? completion;
    } else if (type === 'message_stop') {
      completion = completion ?? normalizeProviderCompletion(undefined, true);
    }
    result.completion = completion;
    if (type === 'content_block_delta' && delta) {
      if (delta.type === 'text_delta' && typeof delta.text === 'string') {
        result.chunkText = delta.text;
      }
      if (
        delta.type === 'thinking_delta' &&
        typeof delta.thinking === 'string'
      ) {
        result.reasoning = delta.thinking;
      }
    }
    if (inputTokens !== undefined || outputTokens !== undefined) {
      result.usage = mapAnthropicUsage({
        input_tokens: inputTokens,
        output_tokens: outputTokens,
      });
    }
    return result;
  };
};

const buildAnthropicRequestBody = (
  request: AiProviderRequest,
  model: string,
  stream: boolean,
  /** 中文：当前模型能力 Profile 确认的结构化输出等级。 */
  structuredOutput: AiStructuredOutputLevel,
  /** 中文：当前请求经能力 Profile 裁剪后的通用生成意图。 */
  generationIntent: AiGenerationIntent,
  /** 中文：能力确认后允许使用的 Claude 默认温度；未知能力时为空。 */
  defaultTemperature?: number
): Record<string, unknown> => {
  const { system, messages } = buildMessages(
    request,
    structuredOutput,
    generationIntent.outputJsonSchema
  );
  const sampling = generationIntent.sampling;
  return {
    model,
    max_tokens:
      typeof generationIntent.resourcePolicy?.maxOutputTokens === 'number' &&
      Number.isFinite(generationIntent.resourcePolicy.maxOutputTokens) &&
      generationIntent.resourcePolicy.maxOutputTokens > 0
        ? Math.round(generationIntent.resourcePolicy.maxOutputTokens)
        : DEFAULT_MAX_TOKENS,
    ...(sampling?.temperature !== undefined
      ? { temperature: sampling.temperature }
      : defaultTemperature !== undefined
        ? { temperature: defaultTemperature }
        : {}),
    ...(sampling?.topP !== undefined ? { top_p: sampling.topP } : {}),
    ...(sampling?.stop?.length ? { stop_sequences: sampling.stop } : {}),
    ...(system ? { system } : {}),
    messages,
    ...(stream ? { stream: true } : {}),
  };
};

const buildInputText = (request: AiProviderRequest): string => {
  if (request.envelope?.renderedPrompt?.trim().length) {
    return request.envelope.renderedPrompt;
  }
  if (request.prompt?.trim().length) {
    return request.prompt;
  }
  if (request.envelope?.normalizedMessages?.length) {
    return request.envelope.normalizedMessages
      .map(item => `${item.role}: ${item.content}`)
      .join('\n');
  }
  throw new Error('Claude request requires prompt or messages.');
};

type AnthropicRequestMessages = {
  /** Anthropic Messages API 顶层系统指令。 */
  system?: string;
  /** Anthropic Messages API 仅允许 user/assistant 的会话消息。 */
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
};

const buildMessages = (
  request: AiProviderRequest,
  /** 中文：当前模型能力 Profile 确认的结构化输出等级。 */
  structuredOutput: AiStructuredOutputLevel,
  /** 中文：能力裁剪后的任务 JSON Schema；仅用于公共提示词适配。 */
  outputJsonSchema?: AiGenerationIntent['outputJsonSchema']
): AnthropicRequestMessages => {
  const messages: Array<{ role: string; content: string }> = [];

  // Add messages from envelope if available
  if (request.envelope?.normalizedMessages?.length) {
    for (const msg of request.envelope.normalizedMessages) {
      messages.push({
        role: msg.role,
        content: msg.content,
      });
    }
  } else {
    // Fallback to building from prompt
    const input = buildInputText(request);
    messages.push({
      role: 'user',
      content: input,
    });
  }

  // Add prefill assistant message if provided
  if (request.prefill) {
    messages.push({
      role: 'assistant',
      content: request.prefill,
    });
  }

  const preparedMessages = prepareStructuredOutputMessages({
    messages: messages as Array<{
      role: 'system' | 'user' | 'assistant';
      content: string;
    }>,
    outputJsonSchema,
    structuredOutput,
  });
  const system = preparedMessages
    .filter(message => message.role === 'system')
    .map(message => message.content.trim())
    .filter(Boolean)
    .join('\n\n');
  return {
    ...(system ? { system } : {}),
    messages: preparedMessages
      .filter(
        (message): message is { role: 'user' | 'assistant'; content: string } =>
          message.role === 'user' || message.role === 'assistant'
      )
      .map(message => ({ role: message.role, content: message.content })),
  };
};

/**
 * Anthropic Claude provider backed by Messages API.
 */
export class AnthropicAiProvider implements AiProviderTransport {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly signalProvider?: () => AbortSignal | undefined;
  /** 中文：当前 Claude 模型的统一能力快照。 */
  private readonly capabilityProfile: ReturnType<
    typeof resolveModelCapabilityProfile
  >;

  constructor(config: AnthropicProviderConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model ?? DEFAULT_MODEL;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
    this.signalProvider = config.signalProvider;
    this.capabilityProfile = resolveModelCapabilityProfile({
      providerId: 'claude',
      model: this.model,
      modelCapabilities: config.modelCapabilities,
    });
  }

  private async executeRequest(
    request: AiProviderRequest,
    stream: boolean
  ): Promise<{
    /** 中文：已经通过能力校验并收到的 Claude 响应。 */
    response: Response;
    /** 中文：本次请求的安全生成意图诊断。 */
    requestDebug: AnthropicRequestDebug;
  }> {
    const generationResolution = resolveAiProviderGenerationIntent({
      request,
      capabilityProfile: this.capabilityProfile,
      requireStructuredOutput: Boolean(request.outputJsonSchema),
    }).resolution;
    if (generationResolution.error) {
      throw createAiGenerationCapabilityError(generationResolution.error);
    }
    const defaultTemperature =
      this.capabilityProfile.generation.temperature.state === 'supported'
        ? DEFAULT_TEMPERATURE
        : undefined;
    const requestUrl = `${this.baseUrl}/messages`;
    const requestBody = buildAnthropicRequestBody(
      request,
      this.model,
      stream,
      this.capabilityProfile.output.structuredOutputLevel ?? 'prompt_only',
      generationResolution.effective,
      defaultTemperature
    );
    const requestDebug: AnthropicRequestDebug = {
      providerId: 'claude',
      model: this.model,
      endpoint: requestUrl,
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
          'content-type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
          ...(request.egressAuth?.headers ?? {}),
        },
        body: JSON.stringify(requestBody),
        signal: this.signalProvider?.(),
      });
      if (!response.ok) {
        const message = await readErrorMessage(response);
        throw createAnthropicError(response.status, message);
      }
      return { response, requestDebug };
    } catch (error) {
      throw attachAnthropicRequestDebug(error, requestDebug);
    }
  }

  /**
   * 执行不带业务解析的 Claude 请求，只返回供应商原始文本。
   * 具体任务应在上层决定如何把 rawText 解析成计划、复盘或问答结果。
   */
  public async generate(
    /** 当前任务已经组装完成的 Claude Messages 请求。 */
    request: AiProviderRequest
  ): Promise<AiProviderTransportResult> {
    const executed = await this.executeRequest(request, false);
    try {
      const payload =
        (await executed.response.json()) as AnthropicMessageResponse;
      const rawText =
        payload.content
          ?.filter(
            item => item.type === 'text' && typeof item.text === 'string'
          )
          .map(item => item.text ?? '')
          .join('') ?? '';
      const reasoning =
        payload.content
          ?.filter(
            item =>
              item.type === 'thinking' && typeof item.thinking === 'string'
          )
          .map(item => item.thinking ?? '')
          .join('') || undefined;
      return requireProviderTextResult({
        rawText,
        ...(reasoning ? { reasoning } : {}),
        model: payload.model ?? this.model,
        providerRequestId: payload.id,
        usage: payload.usage ? mapAnthropicUsage(payload.usage) : undefined,
        completion: { state: 'completed' },
        provider: { id: 'claude', displayName: 'Claude' },
        _streamDebug: executed.requestDebug,
      });
    } catch (error) {
      throw attachAnthropicRequestDebug(error, executed.requestDebug);
    }
  }

  public async generateStream(
    request: AiProviderRequest,
    onDelta: (delta: AiRawResultDelta) => void
  ): Promise<AiProviderTransportResult> {
    const executed = await this.executeRequest(request, true);
    try {
      if (!executed.response.body) {
        throw new Error('Claude stream response body is missing.');
      }
      const streamResult = await runRawTextStream({
        body: executed.response.body,
        onDelta,
        parseLine: createAnthropicStreamParser(),
      });
      return requireProviderTextResult({
        rawText: streamResult.content,
        ...(streamResult.reasoning
          ? { reasoning: streamResult.reasoning }
          : {}),
        model: streamResult.model ?? this.model,
        providerRequestId: streamResult.providerRequestId,
        completion: streamResult.completion,
        usage: streamResult.usage,
        provider: { id: 'claude', displayName: 'Claude' },
        _streamDebug: executed.requestDebug,
      });
    } catch (error) {
      throw attachAnthropicRequestDebug(error, executed.requestDebug);
    }
  }
}
