// Unit tests for reasoning utility functions.
import { describe, expect, it } from 'vitest';

import {
  extractReasoning,
  hasReasoning,
} from '../../stream/reasoningUtils';

describe('reasoningUtils', () => {
  describe('extractReasoning', () => {
    it('extracts reasoning_content field', () => {
      const obj = { reasoning_content: 'Let me think about this...' };
      expect(extractReasoning(obj)).toBe('Let me think about this...');
    });

    it('extracts reasoning field', () => {
      const obj = { reasoning: 'This is my thought process.' };
      expect(extractReasoning(obj)).toBe('This is my thought process.');
    });

    it('extracts thought field', () => {
      const obj = { thought: 'Hmm, interesting question.' };
      expect(extractReasoning(obj)).toBe('Hmm, interesting question.');
    });

    it('extracts thinking field', () => {
      const obj = { thinking: 'Analyzing the problem...' };
      expect(extractReasoning(obj)).toBe('Analyzing the problem...');
    });

    it('prioritizes reasoning_content over other fields', () => {
      const obj = {
        reasoning_content: 'Primary reasoning',
        reasoning: 'Secondary reasoning',
        thought: 'Tertiary thought',
      };
      expect(extractReasoning(obj)).toBe('Primary reasoning');
    });

    it('returns undefined for empty string', () => {
      const obj = { reasoning_content: '' };
      expect(extractReasoning(obj)).toBeUndefined();
    });

    it('returns undefined for whitespace-only string', () => {
      const obj = { reasoning_content: '   ' };
      expect(extractReasoning(obj)).toBeUndefined();
    });

    it('returns undefined when no reasoning field exists', () => {
      const obj = { content: 'Some content', summary: 'Summary' };
      expect(extractReasoning(obj)).toBeUndefined();
    });

    it('returns undefined for null input', () => {
      expect(extractReasoning(null as any)).toBeUndefined();
    });

    it('returns undefined for non-object input', () => {
      expect(extractReasoning('string' as any)).toBeUndefined();
      expect(extractReasoning(123 as any)).toBeUndefined();
    });

    it('handles null field values', () => {
      const obj = { reasoning_content: null };
      expect(extractReasoning(obj)).toBeUndefined();
    });
  });

  describe('hasReasoning', () => {
    it('returns true when reasoning_content exists', () => {
      const obj = { reasoning_content: 'Thinking...' };
      expect(hasReasoning(obj)).toBe(true);
    });

    it('returns false when reasoning is empty', () => {
      const obj = { reasoning_content: '' };
      expect(hasReasoning(obj)).toBe(false);
    });

    it('returns false when no reasoning field exists', () => {
      const obj = { content: 'Some content' };
      expect(hasReasoning(obj)).toBe(false);
    });
  });

});
