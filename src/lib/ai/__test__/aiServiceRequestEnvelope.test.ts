import { describe, expect, it } from 'vitest';

import { DEFAULT_SYSTEM_PROMPT } from 'shared/ai/systemPrompt';
import { buildAiServiceRequestEnvelope } from '../aiServiceRequestEnvelope';

describe('aiServiceRequestEnvelope', () => {
  it('prefers request-level system prompt over service default', () => {
    const result = buildAiServiceRequestEnvelope({
      input: {
        question: '介绍一下你自己',
        systemPrompt: 'task system prompt',
      },
      defaultSystemPrompt: DEFAULT_SYSTEM_PROMPT,
    });

    expect(result.systemPrompt).toBe('task system prompt');
    expect(result.envelope.systemInstruction).toBe('task system prompt');
  });

  it('uses service default when request-level system prompt is absent', () => {
    const result = buildAiServiceRequestEnvelope({
      input: {
        question: '介绍一下你自己',
      },
      defaultSystemPrompt: 'service default',
    });

    expect(result.systemPrompt).toBe('service default');
    expect(result.envelope.systemInstruction).toBe('service default');
  });

  it('normalizes explicit message overrides into the envelope', () => {
    const result = buildAiServiceRequestEnvelope({
      input: {
        question: 'ignored',
      },
      defaultSystemPrompt: 'service default',
      messagesOverride: [
        { role: 'system', content: 'custom system' },
        { role: 'user', content: 'custom user' },
      ],
    });

    expect(result.envelope.normalizedMessages).toEqual([
      {
        role: 'system',
        content: expect.stringContaining('custom system'),
      },
      {
        role: 'user',
        content: 'custom user',
      },
    ]);
  });
});
