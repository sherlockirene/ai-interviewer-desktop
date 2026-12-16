import { describe, expect, it } from 'vitest';
import { AnswerMapper } from '../answer';
import type { AiAnswer } from '../../ai/contracts';

describe('AnswerMapper', () => {
  it('should map AiAnswer to AnswerViewModel', () => {
    const aiAnswer: AiAnswer = {
      summary: 'Test summary',
      keyPoints: ['Point 1', 'Point 2'],
      explanation: 'Test explanation',
      reasoning: 'Test reasoning',
      usage: {
        unit: 'token',
        quantity: 100,
        inputQuantity: 50,
        outputQuantity: 50,
        textInputTokens: 30,
        imageInputTokens: 20,
        rawUsagePayload: {
          image_tokens: 20,
        },
      },
      provider: {
        id: 'openai',
        displayName: 'OpenAI',
      },
    };

    const viewModel = AnswerMapper.toViewModel(aiAnswer);

    expect(viewModel.summary).toBe('Test summary');
    expect(viewModel.keyPoints).toEqual(['Point 1', 'Point 2']);
    expect(viewModel.usage).toEqual({
      input: 50,
      output: 50,
      textInputTokens: 30,
      imageInputTokens: 20,
      rawUsagePayload: {
        image_tokens: 20,
      },
    });
    expect(viewModel.provider).toEqual({
      id: 'openai',
      displayName: 'OpenAI',
    });
  });

  it('should handle missing optional fields', () => {
    const aiAnswer: AiAnswer = {
      summary: 'Test',
      keyPoints: [],
      explanation: 'Test',
    };

    const viewModel = AnswerMapper.toViewModel(aiAnswer);

    expect(viewModel.usage).toBeUndefined();
    expect(viewModel.provider).toBeUndefined();
  });
});
