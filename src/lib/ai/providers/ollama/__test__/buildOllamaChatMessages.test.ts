import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiProviderRequest } from '../../../types';
import { buildOllamaChatMessages } from '../ollamaChatBuilder';
import type { OllamaChatMessage } from '../ollamaChatTypes';

const { appLoggerMock, ipcRendererInvokeMock } = vi.hoisted(() => ({
  appLoggerMock: {
    debug: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
  ipcRendererInvokeMock: vi.fn(async (channel: string, appUrl: string) => {
    if (channel === 'screenshot:readAsBase64') {
      try {
        const url = new URL(appUrl);
        if (url.protocol === 'app:' && url.host === 'screenshots') {
          const pathParts = url.pathname.split('/').filter(Boolean);
          if (pathParts.length >= 2) {
            const [sessionId, ...filenameParts] = pathParts;
            return `mocked_base64_${filenameParts.join('_')}`;
          }
        }
      } catch {
        // fall through
      }
      return null;
    }
    return null;
  }),
}));

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: ipcRendererInvokeMock,
  },
}));

vi.mock('../../../../logger', () => ({
  createAppLogger: () => appLoggerMock,
}));

vi.mock('../../../requestComposers/resolveImageRefs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../requestComposers/resolveImageRefs')>();
  return {
    ...actual,
    resolveImageRefs: actual.resolveImageRefs,
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  appLoggerMock.warn.mockClear();
  ipcRendererInvokeMock.mockClear();
});

describe('buildOllamaChatMessages', () => {
  it('should use normalizedMessages when available', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System prompt',
        userQuestion: 'User question',
        renderedPrompt: 'Rendered prompt',
        normalizedMessages: [
          { role: 'system', content: 'You are a helpful assistant' },
          { role: 'user', content: 'Hello' },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(2);
    expect(messages[0]).toEqual({ role: 'system', content: 'You are a helpful assistant' });
    expect(messages[1]).toEqual({ role: 'user', content: 'Hello' });
  });

  it('should support all message roles', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          { role: 'system', content: 'System message' },
          { role: 'user', content: 'User message' },
          { role: 'assistant', content: 'Assistant message' },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(3);
    expect(messages[0].role).toBe('system');
    expect(messages[1].role).toBe('user');
    expect(messages[2].role).toBe('assistant');
  });

  it('should fallback to renderedPrompt when normalizedMessages is empty', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Full rendered prompt',
        normalizedMessages: [],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual({ role: 'user', content: 'Full rendered prompt' });
  });

  it('should fallback to prompt string when envelope is not available', async () => {
    const request: AiProviderRequest = {
      prompt: 'Simple prompt text',
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual({ role: 'user', content: 'Simple prompt text' });
  });

  it('should throw error when no valid input is provided', async () => {
    const request: AiProviderRequest = {};

    await expect(buildOllamaChatMessages(request)).rejects.toThrow(
      'Ollama chat request requires messages, renderedPrompt, or prompt.'
    );
  });

  it('should filter out messages with empty content', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          { role: 'system', content: 'Valid message' },
          { role: 'user', content: '' },
          { role: 'assistant', content: 'Another valid message' },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(2);
    expect(messages[0].content).toBe('Valid message');
    expect(messages[1].content).toBe('Another valid message');
  });

  it('strips historical images and resolves current images to base64', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          { role: 'system', content: 'System message' },
          {
            role: 'user',
            content: 'Historical user message',
            images: ['/path/to/historical-1.png', '/path/to/historical-2.png'],
          },
          { role: 'assistant', content: 'Assistant reply' },
          {
            role: 'user',
            content: 'Current user message',
            images: ['/path/to/current-1.png', '/path/to/current-2.png'],
          },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(4);
    expect(messages[1]).toEqual({
      role: 'user',
      content: 'Historical user message',
    });
    expect(messages[3]).toEqual({
      role: 'user',
      content: 'Current user message',
      images: ['/path/to/current-1.png', '/path/to/current-2.png'],
    });
  });

  it('keeps the current user turn when content is empty but images exist', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          { role: 'system', content: 'System message' },
          {
            role: 'user',
            content: '',
            images: ['/path/to/historical-1.png'],
          },
          { role: 'assistant', content: 'Assistant reply' },
          {
            role: 'user',
            content: '',
            images: ['/path/to/current.png'],
          },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(3);
    expect(messages[0]).toEqual({ role: 'system', content: 'System message' });
    expect(messages[1]).toEqual({ role: 'assistant', content: 'Assistant reply' });
    expect(messages[2]).toEqual({ role: 'user', content: '', images: ['/path/to/current.png'] });
  });

  it('extracts base64 from data URLs (Ollama accepts base64 chunks)', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          {
            role: 'user',
            content: 'Explain this image',
            images: ['data:image/png;base64,abc123xyz'],
          },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual({
      role: 'user',
      content: 'Explain this image',
      images: ['abc123xyz'],
    });
  });

  it('skips malformed data URLs and warns', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          {
            role: 'user',
            content: 'Broken image',
            images: ['data:image/png,not-base64-encoded'],
          },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(1);
    expect(messages[0].images).toBeUndefined();
    expect(appLoggerMock.warn).toHaveBeenCalledWith(
      'ai.image.resolve',
      expect.objectContaining({
        strategy: 'path',
        reason: 'invalid_data_url_format',
      })
    );
  });

  it('passes through remote URLs as-is', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          {
            role: 'user',
            content: 'Explain this image',
            images: ['https://example.com/image.png'],
          },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual({
      role: 'user',
      content: 'Explain this image',
      images: ['https://example.com/image.png'],
    });
  });

  it('resolves app:// URLs to base64 via IPC', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          {
            role: 'user',
            content: 'Explain this screenshot',
            images: ['app://screenshots/session-abc/shot-1.png'],
          },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual({
      role: 'user',
      content: 'Explain this screenshot',
      images: ['mocked_base64_shot-1.png'],
    });
  });

  it('preserves only current user images in multi-turn with mixed ref types', async () => {
    const request: AiProviderRequest = {
      envelope: {
        systemInstruction: 'System',
        userQuestion: 'Question',
        renderedPrompt: 'Rendered',
        normalizedMessages: [
          { role: 'system', content: 'System prompt' },
          {
            role: 'user',
            content: 'Q1',
            images: ['data:image/png;base64,history'],
          },
          { role: 'assistant', content: 'A1' },
          {
            role: 'user',
            content: 'Q2',
            images: [
              'https://example.com/remote.png',
              '/absolute/local/path.png',
            ],
          },
        ],
      },
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages[1].images).toBeUndefined();
    expect(messages[3].images).toEqual([
      'https://example.com/remote.png',
      '/absolute/local/path.png',
    ]);
  });

  it('integrates with createAiRequestEnvelope: inputEvidence flows to images in final messages', async () => {
    const { createAiRequestEnvelope } = await import('../../../aiRequestEnvelope');

    const envelope = createAiRequestEnvelope({
      input: {
        question: 'What is this image?',
        inputEvidence: [
          {
            kind: 'image' as const,
            mime: 'image/png',
            source: 'screenshot' as const,
            imageRef: '/path/to/screenshot.png',
          },
        ],
      },
      systemPrompt: 'You are a helpful assistant',
    });

    const request: AiProviderRequest = {
      prompt: envelope.renderedPrompt,
      envelope,
    };

    const messages: OllamaChatMessage[] = await buildOllamaChatMessages(request);

    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe('system');
    expect(messages[1].role).toBe('user');
    expect(messages[1].content).toBe('What is this image?');
    // Images from inputEvidence should flow through to the final Ollama message
    expect(messages[1].images).toEqual(['/path/to/screenshot.png']);
  });
});
