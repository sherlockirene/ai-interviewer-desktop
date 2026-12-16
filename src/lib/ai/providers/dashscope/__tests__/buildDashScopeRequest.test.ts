// Tests for DashScope request builder
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashScopeRequest } from '../buildDashScopeRequest';
import type { AiMessage } from '../../../types';

describe('DashScope 原生思考强度', () => {
  it('绕过公共协商的非法互斥组合在协议出口拒绝，不暗中重分配预算', async () => {
    await expect(buildDashScopeRequest([{ role: 'user', content: 'test' }],
      'qwen3.8-flash', { reasoning: { enabled: true, effort: 'medium', budgetTokens: 4096 } }))
      .rejects.toMatchObject({ code: 'capability_unavailable', parameter: 'reasoning.budgetTokens' });
  });
  it.each(['low', 'medium', 'max'] as const)('将公共 %s 档位写入原生 parameters，而非遗留字段', async effort => {
    const request = await buildDashScopeRequest([{ role: 'user', content: 'test' }],
      'qwen3.8-flash', { reasoning: { enabled: true, effort }, reasoning_effort: 'invalid' });
    expect(request.parameters?.reasoning_effort).toBe(effort === 'max' ? 'xhigh' : effort);
    expect(request.parameters).not.toHaveProperty('reasoning');
    expect(request.parameters).not.toHaveProperty('thinking_budget');
  });
  it('关闭思考时不下发历史强度；非声明模型不透传遗留协议字段', async () => {
    const request = await buildDashScopeRequest([{ role: 'user', content: 'test' }],
      'qwen3-8b', { reasoning: { enabled: false, effort: 'max' }, reasoning_effort: 'max' });
    expect(request.parameters?.enable_thinking).toBe(false);
    expect(request.parameters).not.toHaveProperty('reasoning_effort');
  });
});

const { ipcRendererInvokeMock } = vi.hoisted(() => ({
  ipcRendererInvokeMock: vi.fn(async (channel: string, appUrl: string) => {
    if (channel === 'screenshot:resolvePath') {
      try {
        const url = new URL(appUrl);
        if (url.protocol === 'app:' && url.host === 'screenshots') {
          const pathParts = url.pathname.split('/').filter(Boolean);
          if (pathParts.length >= 2) {
            const [sessionId, ...filenameParts] = pathParts;
            return `/tmp/test-userData/sessions/${sessionId}/screenshots/${filenameParts.join('/')}`;
          }
        }
      } catch {
        // fall through
      }
      return null;
    }
    if (channel === 'screenshot:readAsBase64') {
      return `mocked_base64_${appUrl}`;
    }
    return null;
  }),
}));

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: ipcRendererInvokeMock,
  },
}));

const { appLoggerMock } = vi.hoisted(() => ({
  appLoggerMock: {
    debug: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

const { readImageFileAsDataUrlMock } = vi.hoisted(() => ({
  readImageFileAsDataUrlMock: vi.fn(async (path: string) => {
    return `data:image/png;base64,${path}_mocked`;
  }),
}));

vi.mock('../../../../logger', () => ({
  createAppLogger: () => appLoggerMock,
}));

vi.mock('../../../../file/readImageFile', () => ({
  readImageFileAsDataUrl: readImageFileAsDataUrlMock,
}));

vi.mock('../../../../main/screenshot/screenshotUrlResolver', () => ({}));

vi.mock('../../../../shared/screenshot/resolveScreenshotAppUrl', () => ({}));

// Mock window.App.screenshot.resolvePath
const resolvePathMock = vi.fn(async (url: string) => {
  if (url === 'app://screenshots/session-1/shot.png') {
    return '/tmp/userData/sessions/session-1/screenshots/shot.png';
  }
  return null;
});

// setting up test global
(global as any).window = {
  App: {
    screenshot: {
      resolvePath: resolvePathMock,
      save: vi.fn(),
      delete: vi.fn(),
      deleteSession: vi.fn(),
    },
  },
};

beforeEach(() => {
  readImageFileAsDataUrlMock.mockClear();
  ipcRendererInvokeMock.mockClear();
  resolvePathMock.mockClear();
  appLoggerMock.debug.mockClear();
  appLoggerMock.warn.mockClear();
  appLoggerMock.info.mockClear();
  appLoggerMock.error.mockClear();
});

describe('buildDashScopeRequest', () => {
  it.each(['json_schema', 'json_object', 'prompt_only'] as const)(
    '原生 %s 请求保留完整生成上限',
    async structuredOutput => {
      const result = await buildDashScopeRequest(
        [{ role: 'user', content: '结果' }],
        'qwen3.6-flash',
        { reasoning: { enabled: true } },
        undefined,
        { type: 'object' },
        structuredOutput,
        { maxOutputTokens: 512, generationLimitScope: 'total' }
      );
      expect(result.parameters?.max_completion_tokens).toBe(512);
      expect(result.parameters?.max_tokens).toBeUndefined();
      expect(result.parameters?.enable_thinking).toBe(true);
    }
  );

  it('分离型使用公共分配的回答和思考额度，不重新分配', async () => {
    const result = await buildDashScopeRequest(
      [{ role: 'user', content: '结果' }],
      'qwen3-8b',
      { reasoning: { enabled: true, budgetTokens: 300 } },
      undefined,
      undefined,
      'prompt_only',
      {
        maxOutputTokens: 512,
        maxAnswerTokens: 212,
        generationLimitScope: 'total',
      }
    );
    expect(result.parameters?.max_tokens).toBe(212);
    expect(result.parameters?.thinking_budget).toBe(300);
    expect(result.parameters?.max_completion_tokens).toBeUndefined();
  });
  it('使用上层冻结的模型 Profile 判断输入模态，不重新按模型名猜测', async () => {
    const messages: AiMessage[] = [
      {
        role: 'user',
        content: '描述图片',
        images: ['data:image/png;base64,inline-image'],
      },
    ];

    await expect(
      buildDashScopeRequest(
        messages,
        'qwen-vl-max',
        undefined,
        undefined,
        undefined,
        'prompt_only',
        undefined,
        {
          providerId: 'aliyun',
          model: 'qwen-vl-max',
          capabilitySource: 'provider_metadata',
          inputModalities: ['text'],
          imageInput: { state: 'unsupported' },
          reasoning: { state: 'unknown' },
          generation: {
            temperature: { state: 'unknown' },
            topP: { state: 'unknown' },
            stop: { state: 'unknown' },
          },
          output: { structuredOutput: 'unknown' },
          constraints: [],
        }
      )
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'aliyun_model_not_multimodal',
    });
  });

  it('按结构化输出能力启用 JSON Object 或仅使用 Prompt 约束', async () => {
    const messages = [{ role: 'user' as const, content: '生成结果' }];
    const schema = {
      type: 'object',
      properties: { summary: { type: 'string' } },
    };

    const jsonObjectResult = await buildDashScopeRequest(
      messages,
      'qwen3-max',
      undefined,
      undefined,
      schema,
      'json_object'
    );
    const promptOnlyResult = await buildDashScopeRequest(
      messages,
      'qwen3-max',
      undefined,
      undefined,
      schema,
      'prompt_only'
    );

    expect(jsonObjectResult.parameters?.response_format).toEqual({
      type: 'json_object',
    });
    expect(promptOnlyResult.parameters?.response_format).toBeUndefined();
    expect(
      (promptOnlyResult.input?.messages[0] as { content: string }).content
    ).toContain('仅返回一个 JSON 对象');
  });
  it('should build request with text-only messages', async () => {
    const messages: AiMessage[] = [
      { role: 'system', content: 'You are a helpful assistant.' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there!' },
    ];

    const result = await buildDashScopeRequest(messages, 'qwen-vl-max');

    expect(result.model).toBe('qwen-vl-max');
    // qwen-vl-max is multimodal → uses multimodal endpoint even for text-only
    expect(result.endpoint).toBe(
      '/services/aigc/multimodal-generation/generation'
    );
    expect(result.input!.messages).toHaveLength(3);
    expect(result.input!.messages[0]).toEqual({
      role: 'system',
      content: [{ text: 'You are a helpful assistant.' }],
    });
    expect(result.input!.messages[1]).toEqual({
      role: 'user',
      content: [{ text: 'Hello' }],
    });
  });

  it('keeps data-url and http-url while reading only local paths', async () => {
    const messages: AiMessage[] = [
      { role: 'system', content: 'You are a helpful assistant.' },
      {
        role: 'user',
        content: 'Check this screenshot',
        images: [
          'data:image/png;base64,inline-image',
          'https://example.com/screenshot.png',
          '/tmp/screenshot1.png',
          '/tmp/screenshot2.png',
        ],
      } as AiMessage,
    ];

    const result = await buildDashScopeRequest(messages, 'qwen-vl-max');

    // Multimodal endpoint: uses input.messages format
    expect(result.input).toBeDefined();
    expect(result.input!.messages).toHaveLength(2);
    expect(result.input!.messages[1].role).toBe('user');
    expect(result.input!.messages[1].content).toEqual([
      { text: 'Check this screenshot' },
      { image: 'data:image/png;base64,inline-image' },
      { image: 'https://example.com/screenshot.png' },
      { image: 'data:image/png;base64,/tmp/screenshot1.png_mocked' },
      { image: 'data:image/png;base64,/tmp/screenshot2.png_mocked' },
    ]);
    expect(readImageFileAsDataUrlMock).toHaveBeenCalledTimes(2);
  });

  it('uses multimodal generation endpoint for qwen3.6-flash text requests', async () => {
    const messages: AiMessage[] = [
      { role: 'user', content: 'Explain this question' },
    ];

    const result = await buildDashScopeRequest(messages, 'qwen3.6-flash');

    // qwen3.6-flash is multimodal → multimodal endpoint even for text-only
    expect(result.endpoint).toBe(
      '/services/aigc/multimodal-generation/generation'
    );
    expect(result.input).toBeDefined();
    expect(result.input!.messages).toBeDefined();
    expect(result.input!.messages[0].content).toEqual([
      { text: 'Explain this question' },
    ]);
  });

  it('uses multimodal generation endpoint for qwen3.7-plus image requests', async () => {
    const messages: AiMessage[] = [
      {
        role: 'user',
        content: 'Describe this image',
        images: ['data:image/png;base64,inline-image'],
      } as AiMessage,
    ];

    const result = await buildDashScopeRequest(messages, 'qwen3.7-plus');

    expect(result.endpoint).toBe(
      '/services/aigc/multimodal-generation/generation'
    );
    expect(result.input).toBeDefined();
  });

  it('accepts image input for qwen3.6-flash and uses multimodal endpoint', async () => {
    const messages: AiMessage[] = [
      {
        role: 'user',
        content: 'Describe this image',
        images: ['data:image/png;base64,inline-image'],
      } as AiMessage,
    ];

    const result = await buildDashScopeRequest(messages, 'qwen3.6-flash');

    // qwen3.6-flash is multimodal → accepts images
    expect(result.endpoint).toBe(
      '/services/aigc/multimodal-generation/generation'
    );
    expect(result.input).toBeDefined();
    expect(result.input!.messages[0].content).toEqual([
      { text: 'Describe this image' },
      { image: 'data:image/png;base64,inline-image' },
    ]);
  });

  it.each([
    'qwen3.7-plus',
    'qwen3.6-plus',
    'qwen3.6-flash',
    'qwen3.5-plus',
    'qwen3.5-flash',
  ])('accepts image input for visual model %s', async model => {
    const messages: AiMessage[] = [
      {
        role: 'user',
        content: 'Describe this image',
        images: ['data:image/png;base64,inline-image'],
      } as AiMessage,
    ];

    const result = await buildDashScopeRequest(messages, model);

    expect(result.endpoint).toBe(
      '/services/aigc/multimodal-generation/generation'
    );
    expect(result.input).toBeDefined();
  });

  it.each(['qwen3.7-max', 'qwen3.6-max'])(
    'rejects image input for text-only model %s',
    async model => {
      const messages: AiMessage[] = [
        {
          role: 'user',
          content: 'Describe this image',
          images: ['data:image/png;base64,inline-image'],
        } as AiMessage,
      ];

      await expect(
        buildDashScopeRequest(messages, model)
      ).rejects.toMatchObject({
        code: 'provider_not_configured',
        reason: 'aliyun_model_not_multimodal',
      });
    }
  );

  it('should handle messages without images field', async () => {
    const messages: AiMessage[] = [
      { role: 'user', content: 'Hello without images' },
    ];

    const result = await buildDashScopeRequest(messages, 'qwen-vl-max');

    expect(result.input!.messages).toHaveLength(1);
    expect(
      (result.input!.messages[0] as { images?: string[] }).images
    ).toBeUndefined();
    expect(result.input!.messages[0].content).toEqual([
      { text: 'Hello without images' },
    ]);
  });

  it('should handle empty images array', async () => {
    const messages: AiMessage[] = [
      {
        role: 'user',
        content: 'No images',
        images: [],
      } as AiMessage,
    ];

    const result = await buildDashScopeRequest(messages, 'qwen-vl-max');

    expect(
      (result.input!.messages[0] as { images?: string[] }).images
    ).toBeUndefined();
    expect(result.input!.messages[0].content).toEqual([{ text: 'No images' }]);
  });

  it('preserves only the current user round images in multi-turn conversations', async () => {
    const messages: AiMessage[] = [
      { role: 'system', content: 'System prompt' },
      {
        role: 'user',
        content: 'Q1 with history image',
        images: ['/tmp/history-q1.png'],
      } as AiMessage,
      { role: 'assistant', content: 'A1' },
      { role: 'user', content: 'Q2' },
      { role: 'assistant', content: 'A2' },
      {
        role: 'user',
        content: 'Q3 with mixed images',
        images: [
          'data:image/png;base64,current-inline',
          'https://example.com/current.png',
          '/tmp/q3.png',
        ],
      } as AiMessage,
    ];

    const result = await buildDashScopeRequest(messages, 'qwen-vl-max');

    // Uses multimodal format (input.messages) because images are present
    expect(result.input).toBeDefined();
    expect(result.input!.messages).toHaveLength(6);
    // History user message: no images in content
    expect(result.input!.messages[1].content).toEqual([
      { text: 'Q1 with history image' },
    ]);
    // Current user message: images included
    expect(result.input!.messages[5].role).toBe('user');
    expect(result.input!.messages[5].content).toEqual([
      { text: 'Q3 with mixed images' },
      { image: 'data:image/png;base64,current-inline' },
      { image: 'https://example.com/current.png' },
      { image: 'data:image/png;base64,/tmp/q3.png_mocked' },
    ]);
    expect(readImageFileAsDataUrlMock).toHaveBeenCalledTimes(1);
    expect(readImageFileAsDataUrlMock).toHaveBeenCalledWith('/tmp/q3.png');
  });

  it('skips unreadable local images without throwing', async () => {
    readImageFileAsDataUrlMock.mockImplementation(async (path: string) => {
      if (path === '/tmp/broken.png') {
        throw new Error('read failed');
      }
      return `data:image/png;base64,${path}_mocked`;
    });

    const messages: AiMessage[] = [
      {
        role: 'user',
        content: 'Mixed images',
        images: [
          '/tmp/ok.png',
          '/tmp/broken.png',
          'data:image/png;base64,keep-inline',
        ],
      } as AiMessage,
    ];

    const result = await buildDashScopeRequest(messages, 'qwen-vl-max');

    // Uses multimodal format; broken image is skipped
    expect(result.input).toBeDefined();
    expect(result.input!.messages[0].content).toEqual([
      { text: 'Mixed images' },
      { image: 'data:image/png;base64,/tmp/ok.png_mocked' },
      { image: 'data:image/png;base64,keep-inline' },
    ]);
    expect(readImageFileAsDataUrlMock).toHaveBeenCalledTimes(2);
    expect(readImageFileAsDataUrlMock).toHaveBeenNthCalledWith(
      1,
      '/tmp/ok.png'
    );
    expect(readImageFileAsDataUrlMock).toHaveBeenNthCalledWith(
      2,
      '/tmp/broken.png'
    );
    expect(appLoggerMock.warn).toHaveBeenCalledWith(
      'ai.image.resolve',
      expect.objectContaining({
        strategy: 'base64',
        reason: 'read_failed',
      })
    );
  });

  it('includes parameters when provided', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hello' }];

    const result = await buildDashScopeRequest(messages, 'qwen-vl-max', {
      temperature: 0.7,
      max_tokens: 1024,
      reasoning: { enabled: false },
    });

    expect(result.parameters).toMatchObject({
      temperature: 0.7,
      max_tokens: 1024,
    });
    expect(result.parameters?.enable_thinking).toBe(false);
  });

  it('only maps a common output cap when native structured output is not active', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hello' }];
    const policy = {
      maxOutputTokens: 3072,
    };
    const schema = {
      type: 'object',
      properties: { summary: { type: 'string' } },
    };

    const promptOnly = await buildDashScopeRequest(
      messages,
      'qwen-flash-mock',
      {},
      undefined,
      schema,
      'prompt_only',
      policy
    );
    const schemaMode = await buildDashScopeRequest(
      messages,
      'qwen-flash-mock',
      {},
      undefined,
      schema,
      'json_schema',
      policy
    );

    expect(promptOnly.parameters?.max_tokens).toBe(3072);
    expect(schemaMode.parameters?.max_tokens).toBeUndefined();
  });

  it('does not infer enable_thinking when no generic reasoning intent is provided', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hello' }];

    const result = await buildDashScopeRequest(messages, 'qwen-vl-max', {});

    expect(result.parameters).toBeDefined();
    expect(result.parameters?.enable_thinking).toBeUndefined();
  });

  it('resolves screenshot app:// URLs to data URLs via screenshot IPC read', async () => {
    const messages: AiMessage[] = [
      {
        role: 'user',
        content: 'App URL image',
        images: ['app://screenshots/session-1/shot.png'],
      } as AiMessage,
    ];

    await buildDashScopeRequest(messages, 'qwen-vl-max');

    expect(readImageFileAsDataUrlMock).not.toHaveBeenCalledWith(
      'app://screenshots/session-1/shot.png'
    );
    expect(ipcRendererInvokeMock).toHaveBeenCalledWith(
      'screenshot:readAsBase64',
      'app://screenshots/session-1/shot.png'
    );
  });

  // --- Endpoint selection tests ---

  it('should use multimodal-generation endpoint for text-only messages on multimodal model', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hello' }];

    const result = await buildDashScopeRequest(messages, 'qwen-flash-mock');

    // -mock models are recognized as multimodal via endsWith('-mock')
    expect(result.endpoint).toBe(
      '/services/aigc/multimodal-generation/generation'
    );
  });

  it('should use multimodal endpoint when images present', async () => {
    const messages: AiMessage[] = [
      {
        role: 'user',
        content: 'Describe this',
        images: ['data:image/png;base64,abc'],
      } as AiMessage,
    ];

    const result = await buildDashScopeRequest(messages, 'qwen-flash-mock');

    expect(result.endpoint).toBe(
      '/services/aigc/multimodal-generation/generation'
    );
  });

  it('should use multimodal endpoint with input.messages format for images', async () => {
    const messages: AiMessage[] = [
      {
        role: 'user',
        content: 'Describe this',
        images: ['data:image/png;base64,abc'],
      } as AiMessage,
    ];

    const result = await buildDashScopeRequest(messages, 'qwen-flash-mock');

    expect(result.input).toBeDefined();
    expect(result.input!.messages).toHaveLength(1);
    expect(result.input!.messages[0].content).toEqual([
      { text: 'Describe this' },
      { image: 'data:image/png;base64,abc' },
    ]);
  });

  it('should always use input.messages format for HTTP API compatibility', async () => {
    const messages: AiMessage[] = [
      { role: 'system', content: 'You are helpful' },
      { role: 'user', content: 'Hello' },
    ];

    const result = await buildDashScopeRequest(messages, 'qwen-flash-mock');

    // DashScope HTTP API requires messages inside input object
    // -mock models are multimodal → content as arrays
    expect(result.input).toBeDefined();
    expect(result.input!.messages).toHaveLength(2);
    expect(result.input!.messages[0]).toEqual({
      role: 'system',
      content: [{ text: 'You are helpful' }],
    });
  });

  // --- enable_thinking tests ---

  it('maps generic reasoning disabled to enable_thinking=false', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen-flash-mock', {
      reasoning: { enabled: false },
    });

    expect(result.parameters).toMatchObject({ enable_thinking: false });
  });

  it('maps generic reasoning enabled to enable_thinking=true', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen3.5-flash-mock', {
      reasoning: { enabled: true },
    });

    expect(result.parameters).toMatchObject({ enable_thinking: true });
  });

  it('maps generic reasoning enabled for a thinking model', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'deepseek-r1-mock', {
      reasoning: { enabled: true },
    });

    expect(result.parameters).toMatchObject({ enable_thinking: true });
  });

  it('maps generic reasoning disabled for a non-thinking model', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen3-max', {
      reasoning: { enabled: false },
    });

    expect(result.parameters).toMatchObject({ enable_thinking: false });
  });

  it('maps generic reasoning enabled for qwen3.6', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen3.6-turbo', {
      reasoning: { enabled: true },
    });

    expect(result.parameters).toMatchObject({ enable_thinking: true });
  });

  it('ignores legacy provider reasoning fields', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen-flash-mock', {
      enable_thinking: true,
    });

    expect(result.parameters?.enable_thinking).toBeUndefined();
  });

  it('maps generic reasoning.enabled=false to enable_thinking=false', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen3.6-flash', {
      reasoning: { enabled: false },
    } as Record<string, unknown>);

    expect(result.parameters).toMatchObject({ enable_thinking: false });
    expect(result.parameters).not.toHaveProperty('reasoning');
  });

  it('maps generic reasoning.enabled=true to enable_thinking=true', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen-flash-mock', {
      reasoning: { enabled: true },
    } as Record<string, unknown>);

    expect(result.parameters).toMatchObject({ enable_thinking: true });
    expect(result.parameters).not.toHaveProperty('reasoning');
  });

  it('把通用 reasoning.budgetTokens 翻译为 DashScope thinking_budget', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen3.6-flash', {
      reasoning: { enabled: true, budgetTokens: 2048 },
    } as Record<string, unknown>);

    expect(result.parameters).toMatchObject({
      enable_thinking: true,
      thinking_budget: 2048,
    });
    expect(result.parameters).not.toHaveProperty('reasoning');
  });

  it('does not infer enable_thinking for unknown models', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'unknown-model');

    expect(result.parameters?.enable_thinking).toBeUndefined();
  });

  it('should include result_format: message for HTTP API compatibility', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen-flash-mock');

    expect(result.parameters).toMatchObject({ result_format: 'message' });
  });

  it('should preserve other parameters alongside enable_thinking', async () => {
    const messages: AiMessage[] = [{ role: 'user', content: 'Hi' }];

    const result = await buildDashScopeRequest(messages, 'qwen3.5-flash', {
      temperature: 0.8,
      max_tokens: 2048,
      reasoning: { enabled: true },
    });

    expect(result.parameters).toMatchObject({
      enable_thinking: true,
      temperature: 0.8,
      max_tokens: 2048,
    });
  });
});
