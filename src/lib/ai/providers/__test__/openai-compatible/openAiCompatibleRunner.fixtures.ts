// Shared test fixtures for openAiCompatibleRunner contract coverage.
import { vi } from 'vitest';

import { createOpenAiCompatibleProviderAdapter } from '../../openai-compatible/openAiCompatibleRunner.adapter';
import { createOpenAiCompatibleRunner } from '../../openai-compatible/openAiCompatibleRunner';
import type { ProviderProtocolPlan } from '../../providerProtocolPlanner';
import type { AiStructuredOutputLevel } from 'shared/providers/types';
import type { AiModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import { createProviderReasoningStrategy } from '../../stream/providerReasoningStrategy';

type RunnerFixtureOptions = {
  providerId?: string;
  providerLabel?: string;
  model?: string;
  reasoning?: boolean;
  shouldRetryWithoutJsonMode?: (message: string) => boolean;
  /** 中文注释：测试中指定能力协商后的结构化输出等级。 */
  structuredOutput?: AiStructuredOutputLevel;
  /** 中文注释：测试中注入的统一模型能力 Profile。 */
  capabilityProfile?: AiModelCapabilityProfile;
};

export const createMockLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

export const createStructuredContent = (
  overrides?: Partial<{
    summary: string;
    keyPoints: string[];
    explanation: string;
  }>
): string =>
  JSON.stringify({
    summary: overrides?.summary ?? 'Hello',
    keyPoints: overrides?.keyPoints ?? ['A'],
    explanation: overrides?.explanation ?? 'E',
  });

export const createCompletionResponse = (
  content: string,
  modelOrOptions:
    | string
    | {
        model?: string;
        usage?: Record<string, unknown>;
      } = 'demo-model'
): Response =>
  new Response(
    JSON.stringify({
      id: 'chatcmpl-1',
      model:
        typeof modelOrOptions === 'string'
          ? modelOrOptions
          : (modelOrOptions.model ?? 'demo-model'),
      choices: [
        {
          message: {
            content,
          },
        },
      ],
      ...(typeof modelOrOptions === 'string'
        ? {}
        : (modelOrOptions.usage ? { usage: modelOrOptions.usage } : {})),
    }),
    { status: 200 }
  );

export const createSseResponse = (chunks: string[]): Response => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, { status: 200 });
};

export const createRunnerFixture = (options?: RunnerFixtureOptions) => {
  const logger = createMockLogger();
  const reasoning = options?.reasoning ?? false;
  const providerId = options?.providerId ?? 'openai-compatible';
  const model = options?.model ?? 'demo-model';
  const protocolPlan: ProviderProtocolPlan = {
    providerId,
    protocolFamily: 'openai-compatible',
    reasoning: reasoning
      ? {
          enabled: true,
          deltaField: 'reasoning_content',
          messageField: 'reasoning_content',
        }
      : { enabled: false },
  };
  const structuredOutput =
    options?.structuredOutput ??
    'prompt_only';
  const capabilityProfile: AiModelCapabilityProfile =
    options?.capabilityProfile ?? {
      providerId,
      model,
      capabilitySource: 'manifest',
      inputModalities: ['text'],
      imageInput: { state: 'unsupported' },
      reasoning: { state: reasoning ? 'supported' : 'unknown' },
      generation: {
        temperature: { state: 'unknown' },
        topP: { state: 'unknown' },
        stop: { state: 'unknown' },
      },
      output: {
        structuredOutput: 'supported',
        structuredOutputLevel: structuredOutput,
      },
      constraints: [],
    };

  const runner = createOpenAiCompatibleRunner({
    providerLabel: options?.providerLabel ?? 'OpenAICompatible',
    errorName: 'OpenAiCompatibleApiError',
    apiKey: 'test-key',
    model,
    baseUrl: 'https://example.com/v1',
    temperature: 0.2,
    protocolPlan,
    capabilityProfile,
    logger,
    adapter: createOpenAiCompatibleProviderAdapter({
      ...(reasoning
        ? {
            reasoningStrategy: createProviderReasoningStrategy({
              enabled: true,
              deltaField: 'reasoning_content',
              messageField: 'reasoning_content',
            }),
          }
        : {}),
      ...(options?.shouldRetryWithoutJsonMode
        ? { shouldRetryWithoutJsonMode: options.shouldRetryWithoutJsonMode }
        : {}),
    }),
  });

  return { runner, logger };
};
