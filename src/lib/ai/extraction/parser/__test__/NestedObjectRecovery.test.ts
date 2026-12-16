// 公共具名嵌套对象恢复器的局部边界与截断修复测试。

import { describe, expect, it } from 'vitest';
import { recoverNestedObjects } from '../NestedObjectRecovery';

describe('recoverNestedObjects', () => {
  it('does not recover a same-named child beyond the parent boundary', () => {
    const malformed = `{
      "dimensions": {
        "overall": { "summary": "维度区域已经结束" },
        "broken": "错误"引号",
        "relevance": { "score": 20 }
      }`;

    const result = recoverNestedObjects(malformed, {
      objectFields: {
        dimensions: ['relevance'],
      },
      boundaryFields: {
        dimensions: ['overall'],
      },
    });

    expect(result).toEqual({ data: {}, warnings: [] });
  });

  it('closes one child locally at the next declared sibling field', () => {
    const malformed = `{
      "dimensions": {
        "relevance": {
          "score": 95,
          "detail": { "strength": "直接回应问题" },
        "clarity": {
          "score": 90,
          "detail": { "strength": "表达紧凑" }
        }
      },
      "overall": { "summary": "有效总结" },
      "broken": "错误"引号"
    }`;

    const result = recoverNestedObjects(malformed, {
      objectFields: {
        dimensions: ['relevance', 'clarity'],
      },
      boundaryFields: {
        dimensions: ['overall'],
      },
    });

    expect(result.data.dimensions).toEqual({
      relevance: {
        score: 95,
        detail: { strength: '直接回应问题' },
      },
      clarity: {
        score: 90,
        detail: { strength: '表达紧凑' },
      },
    });
  });

  it('recovers declared strings through a wrapper and a terminal curly quote', () => {
    const malformed = `{
      "overall": {
        "score": 92,
        "detail": {
          "summary": "整体质量较高",
          "fullRewriteExample": "这是模型实际生成的完整改写内容。”
        }
      }`;

    const result = recoverNestedObjects(malformed, {
      objectFields: {},
      stringFields: {
        overall: ['summary', 'fullRewriteExample'],
      },
    });

    expect(result.data.overall).toEqual({
      summary: '整体质量较高',
      fullRewriteExample: '这是模型实际生成的完整改写内容。',
    });
  });
});
