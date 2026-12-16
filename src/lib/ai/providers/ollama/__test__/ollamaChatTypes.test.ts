import { describe, expect, it } from 'vitest';
import type {
  OllamaChatMessage,
  OllamaChatRequest,
  OllamaChatResponse,
} from '../ollamaChatTypes';

describe('OllamaChatTypes', () => {
  describe('OllamaChatMessage', () => {
    it('should create a basic message with role and content', () => {
      const message: OllamaChatMessage = {
        role: 'user',
        content: 'Hello',
      };
      expect(message.role).toBe('user');
      expect(message.content).toBe('Hello');
    });

    it('should support system role', () => {
      const message: OllamaChatMessage = {
        role: 'system',
        content: 'You are a helpful assistant',
      };
      expect(message.role).toBe('system');
    });

    it('should support assistant role', () => {
      const message: OllamaChatMessage = {
        role: 'assistant',
        content: 'I can help you with that',
      };
      expect(message.role).toBe('assistant');
    });

    it('should optionally include images array', () => {
      const message: OllamaChatMessage = {
        role: 'user',
        content: 'Describe this image',
        images: ['base64encodedimage'],
      };
      expect(message.images).toEqual(['base64encodedimage']);
    });
  });

describe('OllamaChatRequest', () => {
    it('should create request with model and messages', () => {
      const request: OllamaChatRequest = {
        model: 'llama2',
        messages: [
          { role: 'system', content: 'You are helpful' },
          { role: 'user', content: 'Hello' },
        ],
      };
      expect(request.model).toBe('llama2');
      expect(request.messages).toHaveLength(2);
    });

    it('should support stream option', () => {
      const request: OllamaChatRequest = {
        model: 'llama2',
        messages: [{ role: 'user', content: 'Hi' }],
        stream: true,
      };
      expect(request.stream).toBe(true);
    });

    it('should support format option', () => {
      const request: OllamaChatRequest = {
        model: 'llama2',
        messages: [{ role: 'user', content: 'Hi' }],
        format: 'json',
      };
      expect(request.format).toBe('json');
    });

    it('should support both stream and format together', () => {
      const request: OllamaChatRequest = {
        model: 'llama2',
        messages: [{ role: 'user', content: 'Hi' }],
        stream: false,
        format: 'json',
      };
      expect(request.stream).toBe(false);
      expect(request.format).toBe('json');
    });
  });

describe('OllamaChatResponse', () => {
    it('should create response with message', () => {
      const response: OllamaChatResponse = {
        model: 'llama2',
        message: {
          role: 'assistant',
          content: 'Hello there!',
        },
        done: true,
      };
      expect(response.model).toBe('llama2');
      expect(response.message?.content).toBe('Hello there!');
      expect(response.done).toBe(true);
    });

    it('should support partial streaming response', () => {
      const response: OllamaChatResponse = {
        model: 'llama2',
        message: {
          role: 'assistant',
          content: 'Hello',
        },
        done: false,
      };
      expect(response.done).toBe(false);
    });

    it('should allow message to be optional', () => {
      const response: OllamaChatResponse = {
        done: true,
      };
      expect(response.done).toBe(true);
      expect(response.message).toBeUndefined();
    });

    it('should support error field', () => {
      const response: OllamaChatResponse = {
        error: 'Model not found',
        done: true,
      };
      expect(response.error).toBe('Model not found');
    });
  });
});
