import { describe, it, expect } from 'vitest';
import { InputSanitizer } from '../InputSanitizer';

describe('InputSanitizer', () => {
  const sanitizer = new InputSanitizer();

  describe('duplicate key handling', () => {
    it('should merge duplicate keys into array when strategy is merge', () => {
      const input = '{"a": 1, "a": 2}';
      const result = sanitizer.sanitize(input, { mergeDuplicateKeys: 'merge' });

      expect(result.data).toEqual({ a: [1, 2] });
      expect(result.warnings).toContain('Duplicate key "a" found, merged into array');
    });

    it('should keep first value when strategy is first', () => {
      const input = '{"a": 1, "a": 2}';
      const result = sanitizer.sanitize(input, { mergeDuplicateKeys: 'first' });

      expect(result.data).toEqual({ a: 1 });
    });

    it('should keep last value when strategy is last', () => {
      const input = '{"a": 1, "a": 2}';
      const result = sanitizer.sanitize(input, { mergeDuplicateKeys: 'last' });

      expect(result.data).toEqual({ a: 2 });
    });
  });

  describe('BOM removal', () => {
    it('should remove BOM from input', () => {
      const input = '\uFEFF{"key": "value"}';
      const result = sanitizer.sanitize(input, {});

      expect(result.data).toEqual({ key: 'value' });
    });
  });

  describe('quote fixing', () => {
    it('should replace single quotes with double quotes', () => {
      const input = "{'key': 'value'}";
      const result = sanitizer.sanitize(input, { fixQuotes: true });

      expect(result.data).toEqual({ key: 'value' });
    });
  });

  describe('trailing comma removal', () => {
    it('should remove trailing commas before closing brace', () => {
      const input = '{"a": 1, "b": 2,}';
      const result = sanitizer.sanitize(input, { removeTrailingCommas: true });

      expect(result.data).toEqual({ a: 1, b: 2 });
    });

    it('should remove trailing commas before closing bracket', () => {
      const input = '[1, 2, 3,]';
      const result = sanitizer.sanitize(input, { removeTrailingCommas: true });

      expect(result.data).toEqual([1, 2, 3]);
    });
  });

  describe('object input', () => {
    it('should return object as-is when input is already an object', () => {
      const input = { key: 'value' };
      const result = sanitizer.sanitize(input, {});

      expect(result.data).toEqual({ key: 'value' });
    });
  });

  it('截断嵌套对象时不把子字段泄漏到根对象', () => {
    const result = sanitizer.sanitize(
      '{"extractedInfo":{"projectExperience":[{"projectName":"项目A"},{"projectName":"项目B',
      { mergeDuplicateKeys: 'last', rejectUnclosedStructure: true }
    );

    expect(result.data).not.toHaveProperty('projectName');
  });
});
