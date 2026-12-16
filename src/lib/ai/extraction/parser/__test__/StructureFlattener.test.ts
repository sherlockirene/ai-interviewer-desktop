import { describe, it, expect } from 'vitest';
import { StructureFlattener } from '../StructureFlattener';
import type { FlattenConfig } from '../types';

describe('StructureFlattener', () => {
  const flattener = new StructureFlattener();

  describe('nested object flattening', () => {
    it('should flatten coreInfo fields to top level', () => {
      const input = {
        extractedInfo: {
          coreInfo: {
            name: '张三',
            position: '工程师',
          },
        },
      };

      const config: FlattenConfig = {
        mapping: {
          coreInfo: {
            name: 'name',
            position: 'currentPosition',
          },
        },
        conflictResolution: 'topPriority',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      expect(result.data).toEqual({
        name: '张三',
        currentPosition: '工程师',
      });
    });
  });

  describe('conflict resolution', () => {
    it('should keep top-level value with topPriority strategy', () => {
      const input = {
        name: '顶层名称',
        coreInfo: {
          name: '嵌套名称',
        },
      };

      const config: FlattenConfig = {
        mapping: {
          coreInfo: {
            name: 'name',
          },
        },
        conflictResolution: 'topPriority',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      expect(result.data.name).toEqual('顶层名称');
    });

    it('should merge conflicting values with merge strategy', () => {
      const input = {
        name: '顶层名称',
        coreInfo: {
          name: '嵌套名称',
        },
      };

      const config: FlattenConfig = {
        mapping: {
          coreInfo: {
            name: 'name',
          },
        },
        conflictResolution: 'merge',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      expect(result.data.name).toEqual(['顶层名称', '嵌套名称']);
    });

    it('should use nested value with nestedPriority strategy', () => {
      const input = {
        name: '顶层名称',
        coreInfo: {
          name: '嵌套名称',
        },
      };

      const config: FlattenConfig = {
        mapping: {
          coreInfo: {
            name: 'name',
          },
        },
        conflictResolution: 'nestedPriority',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      expect(result.data.name).toEqual('嵌套名称');
    });
  });

  describe('array preservation', () => {
    it('should preserve arrays without flattening', () => {
      const input = {
        extractedInfo: {
          education: [
            { school: '北大', degree: '硕士' },
            { school: '清华', degree: '博士' },
          ],
        },
      };

      const config: FlattenConfig = {
        mapping: {},
        conflictResolution: 'topPriority',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      expect(result.data.education).toEqual([
        { school: '北大', degree: '硕士' },
        { school: '清华', degree: '博士' },
      ]);
    });
  });

  describe('max depth', () => {
    it('should stop at max depth and warn', () => {
      const input = {
        a: {
          b: {
            c: {
              d: 'deep value',
            },
          },
        },
      };

      const config: FlattenConfig = {
        mapping: {},
        conflictResolution: 'topPriority',
        maxDepth: 2,
      };

      const result = flattener.flatten(input, config);

      expect(result.warnings).toContain('Max depth (2) exceeded at path: a.b.c');
    });
  });

  describe('default flatten behavior', () => {
    it('should recursively flatten when _default is flatten', () => {
      const input = {
        extractedInfo: {
          coreInfo: {
            name: '张三',
            position: '工程师',
          },
          contactInfo: {
            phone: '1234567890',
          },
        },
      };

      const config: FlattenConfig = {
        mapping: {
          _default: 'flatten',
        },
        conflictResolution: 'topPriority',
        maxDepth: 5,
      };

      const result = flattener.flatten(input, config);

      // Should flatten all nested objects
      expect(result.data.name).toEqual('张三');
      expect(result.data.position).toEqual('工程师');
      expect(result.data.phone).toEqual('1234567890');
    });
  });
});
