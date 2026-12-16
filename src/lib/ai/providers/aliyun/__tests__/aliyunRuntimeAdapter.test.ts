// Aliyun pluggable runtime adapter capability propagation tests.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createProvider } from '../index';

describe('Aliyun runtime adapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('passes model capabilities into the native provider', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          output: {
            choices: [
              {
                message: {
                  content: [
                    {
                      text: '{"summary":"ok","keyPoints":[],"explanation":""}',
                    },
                  ],
                },
              },
            ],
          },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = createProvider(
      {
        apiKey: 'test-key',
        baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
        model: 'custom-image-model',
        modelCapabilities: {
          'custom-image-model': {
            inputModalities: ['text', 'image'],
          },
        },
      },
      () => undefined
    );

    await provider.generate({
      envelope: {
        systemInstruction: '',
        userQuestion: 'Describe image',
        renderedPrompt: 'Describe image',
        normalizedMessages: [
          {
            role: 'user',
            content: 'Describe image',
            images: ['data:image/png;base64,abc'],
          },
        ],
      },
    });

    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(String(calls[0]?.[0])).toContain(
      '/services/aigc/multimodal-generation/generation'
    );
  });
});
