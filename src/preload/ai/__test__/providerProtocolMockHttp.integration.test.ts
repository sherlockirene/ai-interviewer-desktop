import { describe, expect, it } from 'vitest';

import { AnthropicAiProvider } from '../../../lib/ai/providers/AnthropicProvider';
import { OpenAiChatProvider } from '../../../lib/ai/providers/OpenAiProvider';
import { VolcengineChatProvider } from '../../../lib/ai/providers/VolcengineProvider';
import type { AiProviderTransport } from '../../../lib/ai/AiProvider';
import type { AiProviderRequest } from '../../../lib/ai/types';

const shouldRun = process.env.RUN_PROVIDER_MOCK_HTTP === '1';
const mockRoot = process.env.PROTOCOL_MOCK_BASE_URL ?? 'http://127.0.0.1:8799';

/** 统一业务请求，供三个协议适配器打到真实后端 mock HTTP 服务。 */
const request: AiProviderRequest = {
  envelope: {
    systemInstruction: '你是面试复盘助手。',
    userQuestion: '解释缓存一致性。',
    renderedPrompt: '解释缓存一致性。',
    normalizedMessages: [
      { role: 'system', content: '你是面试复盘助手。' },
      { role: 'user', content: '解释缓存一致性。' },
    ],
  },
  reasoning: { enabled: true },
  resourcePolicy: { maxOutputTokens: 256 },
  outputJsonSchema: {
    type: 'object',
    required: ['summary', 'keyPoints', 'explanation'],
    properties: {
      summary: { type: 'string' },
      keyPoints: { type: 'array', items: { type: 'string' } },
      explanation: { type: 'string' },
    },
  },
};

const providerCases: ReadonlyArray<{
  /** 开发 mock 的 Provider 标识。 */
  id: string;
  /** 创建真实 HTTP 适配器。 */
  create: () => AiProviderTransport;
}> = [
  {
    id: 'openai-mock',
    create: () =>
      new OpenAiChatProvider({
        apiKey: 'mock-key',
        model: 'gpt-mock',
        baseUrl: `${mockRoot}/mock/openai/v1`,
      }),
  },
  {
    id: 'volcengine-mock',
    create: () =>
      new VolcengineChatProvider({
        apiKey: 'mock-key',
        model: 'doubao-mock',
        baseUrl: `${mockRoot}/mock/volcengine/api/v3`,
      }),
  },
  {
    id: 'claude-mock',
    create: () =>
      new AnthropicAiProvider({
        apiKey: 'mock-key',
        model: 'claude-mock',
        baseUrl: `${mockRoot}/mock/anthropic/v1`,
      }),
  },
];

describe.skipIf(!shouldRun)('provider protocol mock HTTP integration', () => {
  it.each(providerCases)('$id supports sync and streaming generation', async ({ create }) => {
    const provider = create();
    const syncResult = await provider.generate(request);

    expect(syncResult.rawText).toContain('缓存一致性');

    const deltas: unknown[] = [];
    const streamResult = await provider.generateStream?.(request, delta => {
      deltas.push(delta);
    });

    expect(streamResult?.rawText).toContain('缓存一致性');
    expect(deltas.length).toBeGreaterThan(0);
  });
});
