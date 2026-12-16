import { describe, it, expect } from 'vitest';
import { RobustJsonParser } from '../RobustJsonParser';
import type { ParserConfig } from '../types';

describe('RobustJsonParser', () => {
  const parser = new RobustJsonParser();

  describe('full pipeline', () => {
    it('should parse nested resume structure', () => {
      const input = {
        coreInfo: {
          name: '张三',
          currentPosition: '工程师',
        },
        contactInfo: {
          phone: '13800138000',
        },
      };

      const config: ParserConfig = {
        sanitize: {},
        flatten: {
          mapping: {
            coreInfo: {
              name: 'name',
              currentPosition: 'currentPosition',
            },
            contactInfo: {
              phone: 'phone',
            },
          },
          conflictResolution: 'topPriority',
          maxDepth: 5,
        },
        validation: {
          rules: {
            name: { type: 'string', required: true, default: '' },
            currentPosition: { type: 'string', required: false, default: '' },
            phone: { type: 'string', required: false, default: '' },
          },
          strictMode: false,
        },
      };

      const result = parser.parse(input, config);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual({
          name: '张三',
          currentPosition: '工程师',
          phone: '13800138000',
        });
      }
    });
  });

  describe('error handling', () => {
    it('should return error result on invalid input', () => {
      const input = 'not valid json';
      const config: ParserConfig = {
        sanitize: {},
        flatten: {
          mapping: {},
          conflictResolution: 'topPriority',
          maxDepth: 5,
        },
        validation: {
          rules: {},
          strictMode: false,
        },
      };

      const result = parser.parse(input, config);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBeDefined();
      }
    });
  });
});
