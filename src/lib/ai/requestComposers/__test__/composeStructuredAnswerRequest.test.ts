import { describe, expect, it } from 'vitest';
import { composeStructuredAnswerRequest } from '../composeStructuredAnswerRequest';

describe('composeStructuredAnswerRequest', () => {
  it('should attach images to the last user message when inputEvidence is provided', () => {
    const result = composeStructuredAnswerRequest({
      input: {
        question: 'What is this?',
        inputEvidence: [
          {
            kind: 'image' as const,
            mime: 'image/png',
            source: 'screenshot' as const,
            imageRef: '/path/to/image.png',
          },
        ],
      },
      systemPrompt: 'You are a helpful assistant',
    });

    expect(result.normalizedMessages).toHaveLength(2);
    expect(result.normalizedMessages[0]).toEqual({
      role: 'system',
      content: expect.stringContaining('You are a helpful assistant'),
    });
    expect(result.normalizedMessages[1]).toEqual({
      role: 'user',
      content: 'What is this?',
      images: ['/path/to/image.png'],
    });
  });

  it('should attach images to the last user message when messagesOverride is provided', () => {
    const result = composeStructuredAnswerRequest({
      input: {
        question: 'What is this?',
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
      messagesOverride: [
        { role: 'system', content: 'System message' },
        { role: 'user', content: 'User question' },
      ],
    });

    expect(result.normalizedMessages).toHaveLength(2);
    expect(result.normalizedMessages[0]).toEqual({
      role: 'system',
      content: expect.stringContaining('System message'),
    });
    // Images should be attached to the last user message
    expect(result.normalizedMessages[1]).toEqual({
      role: 'user',
      content: 'User question',
      images: ['/path/to/screenshot.png'],
    });
  });

  it('should not include images when inputEvidence is empty', () => {
    const result = composeStructuredAnswerRequest({
      input: {
        question: 'Hello',
        inputEvidence: [],
      },
      systemPrompt: 'System',
    });

    expect(result.normalizedMessages).toHaveLength(2);
    expect((result.normalizedMessages[1] as any).images).toBeUndefined();
  });

  it('should not include images when inputEvidence is undefined', () => {
    const result = composeStructuredAnswerRequest({
      input: {
        question: 'Hello',
      },
      systemPrompt: 'System',
    });

    expect(result.normalizedMessages).toHaveLength(2);
    expect((result.normalizedMessages[1] as any).images).toBeUndefined();
  });

  it('should handle multiple image evidence', () => {
    const result = composeStructuredAnswerRequest({
      input: {
        question: 'Compare these',
        inputEvidence: [
          {
            kind: 'image' as const,
            mime: 'image/png',
            source: 'screenshot' as const,
            imageRef: '/path/to/img1.png',
          },
          {
            kind: 'image' as const,
            mime: 'image/jpeg',
            source: 'upload' as const,
            imageRef: '/path/to/img2.jpg',
          },
        ],
      },
      systemPrompt: 'System',
    });

    expect(result.normalizedMessages[1]).toEqual({
      role: 'user',
      content: 'Compare these',
      images: ['/path/to/img1.png', '/path/to/img2.jpg'],
    });
  });

  it('should preserve existing messagesOverride images and add extracted ones', () => {
    const result = composeStructuredAnswerRequest({
      input: {
        question: 'Q',
        inputEvidence: [
          {
            kind: 'image' as const,
            mime: 'image/png',
            source: 'screenshot' as const,
            imageRef: 'app://screenshots/session-abc/shot.png',
          },
        ],
      },
      systemPrompt: 'System',
      messagesOverride: [
        { role: 'system', content: 'System' },
        { role: 'user', content: 'Q1' },
        { role: 'assistant', content: 'A1' },
        { role: 'user', content: 'Q2' },
      ],
    });

    // Should have 4 messages (system + 3 override)
    expect(result.normalizedMessages).toHaveLength(4);
    // Last user message should have images from inputEvidence
    expect(result.normalizedMessages[3]).toEqual({
      role: 'user',
      content: 'Q2',
      images: ['app://screenshots/session-abc/shot.png'],
    });
  });

  it('should prepend system prompt when messagesOverride has no system message', () => {
    // Simulate assembleAsMessages output: no system message, only user/assistant pairs
    const messagesFromAssembler = [
      { role: 'user' as const, content: 'History Q1' },
      { role: 'assistant' as const, content: 'History A1' },
      { role: 'user' as const, content: 'Memory context content' },
      { role: 'user' as const, content: 'Current question' },
    ];

    const result = composeStructuredAnswerRequest({
      input: {
        question: 'Current question',
      },
      systemPrompt: 'You are a helpful assistant',
      messagesOverride: messagesFromAssembler,
    });

    // System prompt should be prepended
    expect(result.normalizedMessages).toHaveLength(5);
    expect(result.normalizedMessages[0]).toEqual({
      role: 'system',
      content: expect.stringContaining('You are a helpful assistant'),
    });
    // Original messages should follow in same order
    expect(result.normalizedMessages[1]).toEqual({
      role: 'user',
      content: 'History Q1',
    });
    expect(result.normalizedMessages[2]).toEqual({
      role: 'assistant',
      content: 'History A1',
    });
    expect(result.normalizedMessages[3]).toEqual({
      role: 'user',
      content: 'Memory context content',
    });
    expect(result.normalizedMessages[4]).toEqual({
      role: 'user',
      content: 'Current question',
    });
    // Final order: system → history → memory → question
    const roles = result.normalizedMessages.map(m => m.role);
    expect(roles[0]).toBe('system');
    expect(roles.slice(1)).toEqual(['user', 'assistant', 'user', 'user']);
  });

  it('should inject interviewContext into prepended system prompt', () => {
    const messagesFromAssembler = [
      { role: 'user' as const, content: 'History Q' },
      { role: 'user' as const, content: 'Memory content' },
      { role: 'user' as const, content: 'Current question' },
    ];

    const result = composeStructuredAnswerRequest({
      input: {
        question: 'Current question',
        interviewContext: 'Candidate: John, Position: Engineer',
      },
      systemPrompt: 'You are a helpful assistant',
      messagesOverride: messagesFromAssembler,
    });

    const systemContent = result.normalizedMessages[0].content;
    expect(systemContent).toContain('You are a helpful assistant');
    expect(systemContent).toContain('Candidate: John, Position: Engineer');
  });
});
