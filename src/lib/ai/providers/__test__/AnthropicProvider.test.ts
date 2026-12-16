import { describe, expect, it, vi } from 'vitest';

import { AnthropicAiProvider } from '../AnthropicProvider';

describe('AnthropicAiProvider', () => {
  it('返回 Anthropic 的原始文本和请求元数据', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: 'msg_1',
            model: 'claude-3-5-sonnet-20240620',
            content: [
              {
                type: 'text',
                text: '{"summary":"ok","keyPoints":["a"],"explanation":"b"}',
              },
            ],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new AnthropicAiProvider({
      apiKey: 'anthropic-key',
    });

    const result = await provider.generate({
      prompt: 'hello',
    });

    expect(JSON.parse(result.rawText)).toEqual({
      summary: 'ok',
      keyPoints: ['a'],
      explanation: 'b',
    });
    expect(result.provider).toEqual({ id: 'claude', displayName: 'Claude' });
    expect(result._streamDebug).toMatchObject({
      generationIntent: {
        capabilitySource: 'manifest',
        requested: {},
        omitted: [],
        warnings: [],
      },
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('未知模型不发送 Claude 默认温度', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: 'msg_unknown_capability',
            model: 'claude-unknown',
            content: [{ type: 'text', text: '{"ok":true}' }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new AnthropicAiProvider({
      apiKey: 'anthropic-key',
      model: 'claude-unknown',
    });

    await provider.generate({ prompt: 'hello' });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty('temperature');
  });

  it('HTTP 失败时保留生成意图诊断', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'rate limited' }), {
            status: 429,
          })
      )
    );
    const provider = new AnthropicAiProvider({
      apiKey: 'anthropic-key',
      model: 'claude-unknown',
    });

    await expect(provider.generate({ prompt: 'hello' })).rejects.toMatchObject({
      name: 'AnthropicApiError',
      streamDebug: {
        generationIntent: {
          capabilitySource: 'manifest',
          requested: {},
          omitted: [],
          warnings: [],
        },
      },
    });
  });

  it('rejects a one-shot response without text content', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'msg_empty',
              model: 'claude-test',
              content: [{ type: 'thinking', thinking: '只有思考过程' }],
            }),
            { status: 200 }
          )
      )
    );
    const provider = new AnthropicAiProvider({
      apiKey: 'anthropic-key',
      model: 'claude-test',
    });

    await expect(provider.generate({ prompt: 'hello' })).rejects.toMatchObject({
      code: 'provider_empty_response',
      aiTaskPhase: 'provider_transport',
    });
  });

  it('returns raw task content through the provider transport boundary', async () => {
    const rawTaskResult = JSON.stringify({
      title: '岗位复盘计划',
      stages: [],
    });
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: 'msg_raw',
            model: 'claude-test',
            content: [{ type: 'text', text: rawTaskResult }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new AnthropicAiProvider({
      apiKey: 'anthropic-key',
      model: 'claude-test',
    });

    const result = await provider.generate({ prompt: '生成岗位复盘计划' });

    expect(result.rawText).toBe(rawTaskResult);
    expect(result.model).toBe('claude-test');
    expect(result.providerRequestId).toBe('msg_raw');
    expect(result).not.toHaveProperty('answer');
  });

  it('streams raw task content without applying the Q&A parser', async () => {
    const encoder = new TextEncoder();
    const rawTaskResult = JSON.stringify({
      title: '岗位复盘计划',
      stages: [],
    });
    const sse = [
      `event: message_start\ndata: ${JSON.stringify({
        type: 'message_start',
        message: { id: 'msg_stream_raw', model: 'claude-test' },
      })}\n\n`,
      `event: content_block_delta\ndata: ${JSON.stringify({
        type: 'content_block_delta',
        delta: { type: 'text_delta', text: rawTaskResult },
      })}\n\n`,
      `event: message_delta\ndata: ${JSON.stringify({
        type: 'message_delta',
        delta: { stop_reason: 'end_turn' },
      })}\n\n`,
      `event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`,
    ].join('');
    const fetchMock = vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode(sse));
              controller.close();
            },
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new AnthropicAiProvider({
      apiKey: 'anthropic-key',
      model: 'claude-test',
    });

    const result = await provider.generateStream?.(
      { prompt: '生成岗位复盘计划' },
      vi.fn()
    );

    expect(result?.rawText).toBe(rawTaskResult);
    expect(result?.providerRequestId).toBe('msg_stream_raw');
    expect(result?.completion).toEqual({
      state: 'completed',
      finishReason: 'end_turn',
    });
    expect(result?._streamDebug).toMatchObject({
      generationIntent: {
        capabilitySource: 'manifest',
        requested: {},
        omitted: [],
        warnings: [],
      },
    });
    expect(result).not.toHaveProperty('answer');
  });

  it('uses the shared prompt fallback without sending unsupported schema parameters', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            content: [{ type: 'text', text: '{"summary":"ok"}' }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new AnthropicAiProvider({ apiKey: 'anthropic-key' });

    await provider.generate({
      prompt: 'hello',
      outputJsonSchema: {
        type: 'object',
        properties: { summary: { type: 'string' } },
      },
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      { body: string },
    ];
    const body = JSON.parse(init.body) as Record<string, unknown>;
    expect(body).not.toHaveProperty('response_format');
    expect(body).not.toHaveProperty('outputJsonSchema');
    expect(body.system).toContain('仅返回一个 JSON 对象');
  });

  it('maps the common system message to the Anthropic top-level system field', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            content: [{ type: 'text', text: '{"summary":"ok"}' }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new AnthropicAiProvider({ apiKey: 'anthropic-key' });

    await provider.generate({
      envelope: {
        systemInstruction: 'System prompt',
        userQuestion: 'User question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          { role: 'system', content: 'System prompt' },
          { role: 'user', content: 'User question' },
        ],
      },
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      { body: string },
    ];
    const body = JSON.parse(init.body) as {
      system?: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.system).toBe('System prompt');
    expect(body.messages).toEqual([{ role: 'user', content: 'User question' }]);
  });

  it('uses an explicit output cap without treating reserved output as max_tokens', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            content: [{ type: 'text', text: '{"summary":"ok"}' }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new AnthropicAiProvider({ apiKey: 'anthropic-key' });

    await provider.generate({
      prompt: 'first',
      resourcePolicy: {
        maxOutputTokens: 3072,
      },
    });
    await provider.generate({
      prompt: 'second',
      resourcePolicy: {},
    });

    const calls = fetchMock.mock.calls as unknown as Array<
      [unknown, RequestInit]
    >;
    const firstBody = JSON.parse(String(calls[0]?.[1].body)) as {
      max_tokens?: number;
    };
    const secondBody = JSON.parse(String(calls[1]?.[1].body)) as {
      max_tokens?: number;
    };
    expect(firstBody.max_tokens).toBe(3072);
    expect(secondBody.max_tokens).toBe(1024);
  });

  it('把统一采样意图转换为 Anthropic 请求参数', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            content: [{ type: 'text', text: '{"summary":"ok"}' }],
          }),
          { status: 200 }
        )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new AnthropicAiProvider({
      apiKey: 'anthropic-key',
      model: 'claude-test',
      modelCapabilities: {
        'claude-test': {
          inputModalities: ['text'],
          generation: {
            temperature: { supported: true, min: 0, max: 1 },
            topP: { supported: true, min: 0, max: 1 },
            stop: { supported: true },
          },
        },
      },
    });

    await provider.generate({
      prompt: 'hello',
      sampling: {
        temperature: 0.7,
        topP: 0.85,
        stop: ['<END>'],
      },
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      unknown,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.temperature).toBe(0.7);
    expect(body.top_p).toBe(0.85);
    expect(body.stop_sequences).toEqual(['<END>']);
  });

  describe('prefill support', () => {
    it('adds assistant message when prefill is provided', async () => {
      const fetchMock = vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'msg_2',
              model: 'claude-3-5-sonnet-20240620',
              content: [
                {
                  type: 'text',
                  text: '{"summary":"test summary","keyPoints":["p1"],"explanation":"exp"}',
                },
              ],
            }),
            { status: 200 }
          )
      );
      vi.stubGlobal('fetch', fetchMock);
      const provider = new AnthropicAiProvider({
        apiKey: 'anthropic-key',
      });

      await provider.generate({
        prompt: 'hello',
        prefill: '{"summary": ',
      });

      const [, init] = fetchMock.mock.calls[0] as unknown as [
        unknown,
        { body: string },
      ];
      const requestBody = JSON.parse(init.body);
      expect(requestBody.messages).toHaveLength(2);
      expect(requestBody.messages[0]).toEqual({
        role: 'user',
        content: 'hello',
      });
      expect(requestBody.messages[1]).toEqual({
        role: 'assistant',
        content: '{"summary": ',
      });
    });

    it('does not add assistant message when prefill is empty', async () => {
      const fetchMock = vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'msg_3',
              model: 'claude-3-5-sonnet-20240620',
              content: [
                {
                  type: 'text',
                  text: '{"summary":"ok"}',
                },
              ],
            }),
            { status: 200 }
          )
      );
      vi.stubGlobal('fetch', fetchMock);
      const provider = new AnthropicAiProvider({
        apiKey: 'anthropic-key',
      });

      await provider.generate({
        prompt: 'hello',
        prefill: '',
      });

      const [, init] = fetchMock.mock.calls[0] as unknown as [
        unknown,
        { body: string },
      ];
      const requestBody = JSON.parse(init.body);
      expect(requestBody.messages).toHaveLength(1);
      expect(requestBody.messages[0]).toEqual({
        role: 'user',
        content: 'hello',
      });
    });

    it('does not add assistant message when prefill is undefined', async () => {
      const fetchMock = vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'msg_4',
              model: 'claude-3-5-sonnet-20240620',
              content: [
                {
                  type: 'text',
                  text: '{"summary":"ok"}',
                },
              ],
            }),
            { status: 200 }
          )
      );
      vi.stubGlobal('fetch', fetchMock);
      const provider = new AnthropicAiProvider({
        apiKey: 'anthropic-key',
      });

      await provider.generate({
        prompt: 'hello',
      });

      const [, init] = fetchMock.mock.calls[0] as unknown as [
        unknown,
        { body: string },
      ];
      const requestBody = JSON.parse(init.body);
      expect(requestBody.messages).toHaveLength(1);
      expect(requestBody.messages[0]).toEqual({
        role: 'user',
        content: 'hello',
      });
    });

    it('handles prefill with messages-based input', async () => {
      const fetchMock = vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              id: 'msg_5',
              model: 'claude-3-5-sonnet-20240620',
              content: [
                {
                  type: 'text',
                  text: '{"summary":"ok"}',
                },
              ],
            }),
            { status: 200 }
          )
      );
      vi.stubGlobal('fetch', fetchMock);
      const provider = new AnthropicAiProvider({
        apiKey: 'anthropic-key',
      });

      await provider.generate({
        envelope: {
          systemInstruction: 'System prompt',
          userQuestion: 'User question',
          renderedPrompt: 'Rendered',
          normalizedMessages: [
            { role: 'system', content: 'System' },
            { role: 'user', content: 'Question' },
          ],
        },
        prefill: '{"summary": ',
      });

      const [, init] = fetchMock.mock.calls[0] as unknown as [
        unknown,
        { body: string },
      ];
      const requestBody = JSON.parse(init.body);
      expect(requestBody.system).toBe('System');
      expect(requestBody.messages).toHaveLength(2);
      expect(requestBody.messages[0]).toEqual({
        role: 'user',
        content: 'Question',
      });
      expect(requestBody.messages[1]).toEqual({
        role: 'assistant',
        content: '{"summary": ',
      });
    });
  });
});
