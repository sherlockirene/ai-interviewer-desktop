// Integration tests for tokenUsageDisplay with AnswerPayload
import { describe, it, expect } from 'vitest';
import {
  detectUsageDisplayMode,
  type DisplayUsage,
} from 'renderer/shared/ui/StatusBar/tokenUsageDisplay';
import type { AnswerPayload } from '../AnswerArea.types';

describe('tokenUsageDisplay Integration', () => {
  describe('detectUsageDisplayMode with AnswerPayload', () => {
    it('should detect simple mode for basic AnswerPayload with finalTokenUsage', () => {
      const answer: AnswerPayload = {
        summary: 'Test summary',
        keyPoints: ['Point 1'],
        finalTokenUsage: {
          input: 100,
          output: 50,
        },
      };

      expect(detectUsageDisplayMode(answer.finalTokenUsage as DisplayUsage)).toBe('simple');
    });

    it('should detect multimodal mode for Aliyun-like usage', () => {
      const answer: AnswerPayload = {
        summary: 'Test summary',
        keyPoints: ['Point 1'],
        finalTokenUsage: {
          input: 200,
          output: 100,
          textInputTokens: 100,
          imageInputTokens: 100,
        } as DisplayUsage,
      };

      expect(detectUsageDisplayMode(answer.finalTokenUsage as DisplayUsage)).toBe('multimodal');
    });

    it('should detect multimodal mode for audio input tokens', () => {
      const answer: AnswerPayload = {
        summary: 'Test summary',
        keyPoints: ['Point 1'],
        finalTokenUsage: {
          input: 150,
          output: 50,
          audioInputTokens: 50,
        } as DisplayUsage,
      };

      expect(detectUsageDisplayMode(answer.finalTokenUsage as DisplayUsage)).toBe('multimodal');
    });

    it('should detect multimodal mode for video input tokens', () => {
      const answer: AnswerPayload = {
        summary: 'Test summary',
        keyPoints: ['Point 1'],
        finalTokenUsage: {
          input: 500,
          output: 100,
          videoInputTokens: 400,
        } as DisplayUsage,
      };

      expect(detectUsageDisplayMode(answer.finalTokenUsage as DisplayUsage)).toBe('multimodal');
    });

    it('should detect multimodal mode for cached input tokens', () => {
      const answer: AnswerPayload = {
        summary: 'Test summary',
        keyPoints: ['Point 1'],
        finalTokenUsage: {
          input: 100,
          output: 50,
          cachedInputTokens: 80,
        } as DisplayUsage,
      };

      expect(detectUsageDisplayMode(answer.finalTokenUsage as DisplayUsage)).toBe('multimodal');
    });

    it('should handle AnswerPayload without finalTokenUsage', () => {
      const answer: AnswerPayload = {
        summary: 'Test summary',
        keyPoints: ['Point 1'],
      };

      expect(answer.finalTokenUsage as DisplayUsage).toBeUndefined();
    });
  });

  describe('AnswerPayload with provider', () => {
    it('should include provider information in AnswerPayload', () => {
      const answer: AnswerPayload = {
        summary: 'Test summary',
        keyPoints: ['Point 1'],
        finalTokenUsage: {
          input: 100,
          output: 50,
        },
        provider: {
          id: 'aliyun',
          displayName: '阿里云',
        },
      };

      expect(answer.provider).toBeDefined();
      expect(answer.provider?.id).toBe('aliyun');
      expect(answer.provider?.displayName).toBe('阿里云');
    });

    it('should work without provider information', () => {
      const answer: AnswerPayload = {
        summary: 'Test summary',
        keyPoints: ['Point 1'],
        finalTokenUsage: {
          input: 100,
          output: 50,
        },
      };

      expect(answer.provider).toBeUndefined();
    });
  });

  describe('Complete token usage flow', () => {
    it('should handle complete flow from usage to display mode detection', () => {
      // Simulate the complete data flow:
      // AiAnswer -> InterviewViewModelAssembler -> AnswerViewModel -> toAnswerPayload -> AnswerPayload

      const answer: AnswerPayload = {
        summary: 'Rate limiting explanation',
        keyPoints: ['Token bucket', 'Leaky bucket'],
        explanation: 'Detailed explanation here',
        reasoning: '<thinking>Analysis process</thinking>',
        finalTokenUsage: {
          input: 1050,
          output: 500,
          textInputTokens: 500,
          imageInputTokens: 500,
          cachedInputTokens: 50,
        } as DisplayUsage,
        provider: {
          id: 'aliyun',
          displayName: '阿里云',
        },
      };

      // Verify usage data is preserved
      expect((answer.finalTokenUsage as DisplayUsage).input).toBe(1050);
      expect((answer.finalTokenUsage as DisplayUsage).output).toBe(500);

      // Verify multimodal detection
      expect(detectUsageDisplayMode(answer.finalTokenUsage as DisplayUsage)).toBe('multimodal');

      // Verify provider info
      expect(answer.provider?.displayName).toBe('阿里云');
    });

    it('should handle OpenAI-style simple usage', () => {
      const answer: AnswerPayload = {
        summary: 'Simple explanation',
        keyPoints: ['Point 1'],
        finalTokenUsage: {
          input: 100,
          output: 50,
        },
        provider: {
          id: 'openai',
          displayName: 'OpenAI',
        },
      };

      expect(detectUsageDisplayMode(answer.finalTokenUsage as DisplayUsage)).toBe('simple');
      expect(answer.provider?.id).toBe('openai');
    });
  });
});
