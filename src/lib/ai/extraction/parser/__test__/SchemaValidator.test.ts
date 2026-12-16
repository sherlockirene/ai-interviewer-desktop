import { describe, it, expect } from 'vitest';
import { SchemaValidator } from '../SchemaValidator';
import type { ValidationConfig } from '../types';

describe('SchemaValidator', () => {
  const validator = new SchemaValidator();

  describe('type validation', () => {
    it('should validate string type', () => {
      const input = { name: '张三' };
      const config: ValidationConfig = {
        rules: {
          name: { type: 'string', required: false, default: '' },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.name).toEqual('张三');
    });

    it('should use default for missing field', () => {
      const input = {};
      const config: ValidationConfig = {
        rules: {
          name: { type: 'string', required: false, default: '未知' },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.name).toEqual('未知');
      expect(result.warnings).toContain('Field "name" was missing, using default');
    });
  });

  describe('type conversion', () => {
    it('should convert number to string', () => {
      const input = { age: 25 };
      const config: ValidationConfig = {
        rules: {
          age: { type: 'string', required: false, default: '' },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.age).toEqual('25');
    });

    it('should convert string to number', () => {
      const input = { count: '42' };
      const config: ValidationConfig = {
        rules: {
          count: { type: 'number', required: false, default: 0 },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.count).toEqual(42);
    });
  });

  describe('strict mode', () => {
    it('should throw error on type mismatch in strict mode', () => {
      const input = { count: 'not a number' };
      const config: ValidationConfig = {
        rules: {
          count: { type: 'number', required: false, default: 0 },
        },
        strictMode: true,
      };

      expect(() => validator.validate(input, config)).toThrow('expected number');
    });
  });

  describe('array validation', () => {
    it('should validate stringArray type', () => {
      const input = { tags: ['a', 'b', 'c'] };
      const config: ValidationConfig = {
        rules: {
          tags: { type: 'stringArray', required: false, default: [] },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.tags).toEqual(['a', 'b', 'c']);
    });

    it('should convert single value to stringArray', () => {
      const input = { tags: 'single' };
      const config: ValidationConfig = {
        rules: {
          tags: { type: 'stringArray', required: false, default: [] },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.tags).toEqual(['single']);
    });

    it('should validate objectArray type', () => {
      const input = { items: [{ id: 1 }, { id: 2 }] };
      const config: ValidationConfig = {
        rules: {
          items: { type: 'objectArray', required: false, default: [] },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.items).toEqual([{ id: 1 }, { id: 2 }]);
    });

    it('should convert single object to objectArray', () => {
      const input = { item: { id: 1 } };
      const config: ValidationConfig = {
        rules: {
          item: { type: 'objectArray', required: false, default: [] },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.item).toEqual([{ id: 1 }]);
    });
  });

  describe('required fields', () => {
    it('should use default for missing required field in non-strict mode', () => {
      const input = {};
      const config: ValidationConfig = {
        rules: {
          name: { type: 'string', required: true, default: '未知' },
        },
        strictMode: false,
      };

      const result = validator.validate(input, config);

      expect(result.data.name).toEqual('未知');
      expect(result.warnings).toContain('Required field "name" was missing, using default');
    });

    it('should throw error for missing required field in strict mode', () => {
      const input = {};
      const config: ValidationConfig = {
        rules: {
          name: { type: 'string', required: true, default: '未知' },
        },
        strictMode: true,
      };

      expect(() => validator.validate(input, config)).toThrow('Required field "name" is missing');
    });
  });
});
