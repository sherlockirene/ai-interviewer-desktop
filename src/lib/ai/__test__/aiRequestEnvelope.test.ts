import { describe, expect, it } from 'vitest';

import { createAiRequestEnvelope } from '../aiRequestEnvelope';

describe('aiRequestEnvelope', () => {
  it('builds a reusable envelope with prompt and normalized messages', () => {
    const envelope = createAiRequestEnvelope({
      input: {
        question: 'Explain event loop basics.',
        context: 'Target audience: junior engineers.',
      },
      systemPrompt: 'Custom system guidance.',
    });

    expect(envelope.systemInstruction).toBe('Custom system guidance.');
    expect(envelope.userQuestion).toBe('Explain event loop basics.');
    expect(envelope.context).toBe('Target audience: junior engineers.');
    expect(envelope.renderedPrompt).toContain('Custom system guidance.');
    expect(envelope.renderedPrompt).toContain('Explain event loop basics.');
    // normalizedMessages now has separate system and user messages (cache-friendly)
    expect(envelope.normalizedMessages).toHaveLength(2);
    expect(envelope.normalizedMessages[0]).toEqual({
      role: 'system',
      content: expect.stringContaining('Custom system guidance.'),
    });
    // 通用信封不再偷偷注入问答字段；格式要求由 TaskSpec 显式提供。
    expect(envelope.normalizedMessages[0].content).not.toContain(
      'Respond with a JSON object containing:'
    );
    expect(envelope.normalizedMessages[1]).toEqual({
      role: 'user',
      content: expect.stringContaining('Explain event loop basics.'),
    });
  });

  it('keeps generic system content free of task-specific answer fields', () => {
    const envelope = createAiRequestEnvelope({
      input: {
        question: 'What is TypeScript?',
      },
      systemPrompt: 'You are a helpful assistant.',
    });

    const systemMessage = envelope.normalizedMessages.find(
      m => m.role === 'system'
    );
    const userMessage = envelope.normalizedMessages.find(m => m.role === 'user');

    expect(systemMessage).toBeDefined();
    expect(systemMessage?.content).toContain('You are a helpful assistant.');
    expect(systemMessage?.content).toBe('You are a helpful assistant.');
    expect(systemMessage?.content).not.toContain(
      'Respond with a JSON object containing:'
    );

    expect(userMessage).toBeDefined();
    expect(userMessage?.content).toBe('What is TypeScript?');
  });

  it('user message includes context when provided', () => {
    const envelope = createAiRequestEnvelope({
      input: {
        question: 'Explain this.',
        context: 'Some relevant context',
      },
      systemPrompt: 'System guidance.',
    });

    const userMessage = envelope.normalizedMessages.find(m => m.role === 'user');

    expect(userMessage?.content).toContain('Context:');
    expect(userMessage?.content).toContain('Some relevant context');
    expect(userMessage?.content).toContain('Explain this.');
  });

  it('keeps raw override messages free of interview-specific system fields', () => {
    const envelope = createAiRequestEnvelope({
      input: {
        question: 'Current question?',
        interviewContext: '候选人：张三\n\n岗位：前端工程师',
      },
      systemPrompt: 'Custom system guidance.',
      messagesOverride: [
        { role: 'user', content: 'Previous Q1' },
        { role: 'assistant', content: 'Previous A1' },
        { role: 'user', content: 'Current question?' },
      ],
    });

    expect(envelope.normalizedMessages).toHaveLength(4);
    expect(envelope.normalizedMessages[0].role).toBe('system');
    expect(envelope.normalizedMessages[0].content).toContain(
      'Custom system guidance.'
    );
    expect(envelope.normalizedMessages[0].content).not.toContain(
      '--- Interview Context ---'
    );
    expect(envelope.normalizedMessages[0].content).not.toContain('候选人：张三');
    expect(envelope.normalizedMessages[0].content).not.toContain(
      'Respond with a JSON object containing:'
    );
    expect(envelope.normalizedMessages[1]).toEqual({
      role: 'user',
      content: 'Previous Q1',
    });
    expect(envelope.normalizedMessages[2]).toEqual({
      role: 'assistant',
      content: 'Previous A1',
    });
    expect(envelope.normalizedMessages[3]).toEqual({
      role: 'user',
      content: 'Current question?',
    });
  });

  it('preserves explicit raw override system messages', () => {
    const overrideMessages = [
      { role: 'system' as const, content: 'Override system guidance.' },
      { role: 'user' as const, content: 'Previous Q' },
      { role: 'assistant' as const, content: 'Previous A' },
      { role: 'user' as const, content: 'Current question?' },
    ];
    const envelope = createAiRequestEnvelope({
      input: {
        question: 'Ignored when messagesOverride provided',
        interviewContext: '候选人：李四',
      },
      systemPrompt: 'Custom system guidance.',
      messagesOverride: overrideMessages,
    });

    expect(envelope.normalizedMessages[0].role).toBe('system');
    expect(envelope.normalizedMessages[0].content).toContain(
      'Override system guidance.'
    );
    expect(envelope.normalizedMessages[0].content).not.toContain(
      'Custom system guidance.'
    );
    expect(envelope.normalizedMessages[0].content).not.toContain(
      '--- Interview Context ---'
    );
    expect(envelope.normalizedMessages[0].content).not.toContain('候选人：李四');
    expect(envelope.normalizedMessages).toHaveLength(4);
    expect(envelope.normalizedMessages[1]).toEqual({
      role: 'user',
      content: 'Previous Q',
    });
    expect(envelope.normalizedMessages[2]).toEqual({
      role: 'assistant',
      content: 'Previous A',
    });
    expect(envelope.normalizedMessages[3]).toEqual({
      role: 'user',
      content: 'Current question?',
    });
  });

  it('renders generic prompts without implicit answer-format fields', () => {
    const envelope = createAiRequestEnvelope({
      input: {
        question: '你是什么模型',
        context: '上下文A',
      },
      systemPrompt: 'Custom system guidance.',
    });

    // renderedPrompt 保留通用输入顺序，但不再携带隐式 QA 格式。
    expect(envelope.renderedPrompt).toContain('Custom system guidance.');
    expect(envelope.renderedPrompt).toContain('Context:\n上下文A');
    expect(envelope.renderedPrompt).toContain('你是什么模型');
    expect(envelope.renderedPrompt).not.toContain(
      'Respond with a JSON object containing:'
    );
  });

  describe('cache-friendly structure', () => {
    it('places fixed system content in system message', () => {
      const envelope = createAiRequestEnvelope({
        input: {
          question: 'Dynamic question',
          context: 'Dynamic context',
        },
        systemPrompt: 'Fixed system prompt',
      });

      const systemMessage = envelope.normalizedMessages.find(
        m => m.role === 'system'
      );

      // System message contains fixed content that can be cached
      expect(systemMessage?.content).toContain('Fixed system prompt');
      expect(systemMessage?.content).not.toContain(
        'Respond with a JSON object containing:'
      );
      // System message should NOT contain dynamic content
      expect(systemMessage?.content).not.toContain('Dynamic question');
      expect(systemMessage?.content).not.toContain('Dynamic context');
    });

    it('places variable content (context + question) in user message', () => {
      const envelope = createAiRequestEnvelope({
        input: {
          question: 'Dynamic question',
          context: 'Dynamic context',
        },
        systemPrompt: 'Fixed system prompt',
      });

      const userMessage = envelope.normalizedMessages.find(
        m => m.role === 'user'
      );

      // User message contains variable content
      expect(userMessage?.content).toContain('Dynamic question');
      expect(userMessage?.content).toContain('Dynamic context');
      // User message should NOT contain fixed format requirements
      expect(userMessage?.content).not.toContain('Respond with a JSON object containing:');
    });

    it('preserves system message content across different questions', () => {
      const systemPrompt = 'You are a helpful assistant.';

      const envelope1 = createAiRequestEnvelope({
        input: { question: 'Question A' },
        systemPrompt,
      });
      const envelope2 = createAiRequestEnvelope({
        input: { question: 'Question B' },
        systemPrompt,
      });

      // System messages should be identical (cache hit potential)
      expect(envelope1.normalizedMessages[0]).toEqual(
        envelope2.normalizedMessages[0]
      );

      // User messages should be different
      expect(envelope1.normalizedMessages[1]).not.toEqual(
        envelope2.normalizedMessages[1]
      );
    });
  });

  describe('memory context integration', () => {
    it('includes memory context in user message for cache efficiency', () => {
      // Simulating DefaultContextAssembler output
      const memoryContext = `Memory context:
  Previous memory entry

Short-term context:
  Q1: Previous question
  A1: Previous answer`;

      const envelope = createAiRequestEnvelope({
        input: {
          question: 'Current question?',
          context: memoryContext,
        },
        systemPrompt: 'System guidance.',
      });

      const systemMessage = envelope.normalizedMessages.find(
        m => m.role === 'system'
      );
      const userMessage = envelope.normalizedMessages.find(
        m => m.role === 'user'
      );

      // Memory context (dynamic) goes in user message
      expect(userMessage?.content).toContain('Memory context:');
      expect(userMessage?.content).toContain('Short-term context:');
      expect(userMessage?.content).toContain('Current question?');

      // System message stays fixed without memory content
      expect(systemMessage?.content).not.toContain('Memory context:');
      expect(systemMessage?.content).not.toContain('Short-term context:');
    });

    it('handles complex memory context with multiple sections', () => {
      const complexContext = [
        'Memory context:',
        '  - Entry from knowledge base A',
        '  - Entry from knowledge base B',
        '',
        'Short-term context:',
        '  Q1: What is React?',
        '  A1: A UI library',
        '  Q2: What is TypeScript?',
        '  A2: Typed JavaScript',
      ].join('\n');

      const envelope = createAiRequestEnvelope({
        input: {
          question: 'How do they work together?',
          context: complexContext,
        },
        systemPrompt: 'You are an expert developer.',
      });

      const userMessage = envelope.normalizedMessages.find(
        m => m.role === 'user'
      );

      // All dynamic content in user message
      expect(userMessage?.content).toContain('Memory context:');
      expect(userMessage?.content).toContain('Entry from knowledge base A');
      expect(userMessage?.content).toContain('Short-term context:');
      expect(userMessage?.content).toContain('What is React?');
      expect(userMessage?.content).toContain('How do they work together?');
    });
  });

  describe('task instructions', () => {
    it('omits structured-answer format requirements when the task provides none', () => {
      const envelope = createAiRequestEnvelope({
        input: {
          question: 'Return extraction JSON only.',
        },
        systemPrompt: '',
      });

      expect(envelope.renderedPrompt).toBe('Return extraction JSON only.');
      expect(envelope.normalizedMessages).toEqual([
        {
          role: 'user',
          content: 'Return extraction JSON only.',
        },
      ]);
    });

    it('keeps custom task system guidance without injecting answer-format requirements', () => {
      const envelope = createAiRequestEnvelope({
        input: {
          question: 'Extract resume fields as JSON.',
        },
        systemPrompt: 'You are a resume extraction engine.',
      });

      expect(envelope.normalizedMessages).toHaveLength(2);
      expect(envelope.normalizedMessages[0]).toEqual({
        role: 'system',
        content: 'You are a resume extraction engine.',
      });
      expect(envelope.normalizedMessages[0].content).not.toContain(
        'Respond with a JSON object containing:'
      );
      expect(envelope.renderedPrompt).not.toContain('Respond with a JSON object containing:');
    });
  });
});
