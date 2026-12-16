import { describe, expect, it } from 'vitest';
import {
  parseAiStructuredObject,
  parseAiStructuredObjectResult,
} from '../parseAiStructuredOutput';

describe('parseAiStructuredOutput', () => {
  it('reuses the shared robust parser for malformed AI JSON', () => {
    const result = parseAiStructuredObject(
      "{'summary':'稳定解析','items':['a','b',],}",
      {
        validation: {
          rules: {
            summary: {
              type: 'string',
              required: true,
              default: '',
            },
            items: {
              type: 'stringArray',
              required: true,
              default: [],
            },
          },
          strictMode: false,
        },
      }
    );

    expect(result).toMatchObject({
      summary: '稳定解析',
      items: ['a', 'b'],
    });
  });

  it('applies validation defaults to valid JSON instead of bypassing schema', () => {
    const result = parseAiStructuredObjectResult(
      JSON.stringify({
        count: '42',
      }),
      {
        validation: {
          rules: {
            count: {
              type: 'number',
              required: true,
              default: 0,
            },
            title: {
              type: 'string',
              required: true,
              default: '未命名',
            },
          },
          strictMode: false,
        },
      }
    );

    expect(result).toMatchObject({
      success: true,
      quality: 'partial',
      missingFields: ['title'],
      data: {
        count: 42,
        title: '未命名',
      },
    });
  });

  it('returns diagnostics for debug files and task-level recovery', () => {
    const result = parseAiStructuredObjectResult(
      [
        {
          source: 'rawText',
          content: 'not json',
        },
        {
          source: 'summary',
          content: "{'summary':'候选内容','items':'single'}",
        },
      ],
      {
        validation: {
          rules: {
            summary: {
              type: 'string',
              required: true,
              default: '',
            },
            items: {
              type: 'stringArray',
              required: true,
              default: [],
            },
          },
          strictMode: false,
        },
      }
    );

    expect(result).toMatchObject({
      success: true,
      source: 'summary',
      data: {
        summary: '候选内容',
        items: ['single'],
      },
    });
    expect(result.success).toBe(true);
    if (!result.success) {
      throw new Error('Expected structured output parsing to succeed');
    }
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        'Field "items" converted from string to stringArray',
      ])
    );
  });

  it('keeps partial data when all candidates fail validation', () => {
    const result = parseAiStructuredObjectResult("{'count':'not-a-number'}", {
      validation: {
        rules: {
          count: {
            type: 'number',
            required: true,
            default: 0,
          },
        },
        strictMode: true,
      },
    });

    expect(result).toMatchObject({
      success: false,
      partialData: {
        count: 'not-a-number',
      },
    });
    expect(result.success).toBe(false);
    if (result.success) {
      throw new Error('Expected structured output parsing to fail');
    }
    expect(result.error).toContain('expected number');
  });

  it('rejects non-object JSON payloads instead of converting strings to records', () => {
    const result = parseAiStructuredObjectResult('"just a string"');

    expect(result).toMatchObject({
      success: false,
      partialData: null,
    });
  });

  it('preserves object arrays instead of stringifying them', () => {
    const result = parseAiStructuredObject(
      JSON.stringify({ items: [{ name: '系统架构', strengths: ['高并发'] }] }),
      {
        validation: {
          rules: {
            items: { type: 'stringArray', required: true, default: [] },
          },
          strictMode: false,
        },
      }
    );

    expect(result.items).toEqual([
      { name: '系统架构', strengths: ['高并发'] },
    ]);
  });

  it('recovers declared child objects without flattening malformed nesting', () => {
    const malformed = `{
      "dimensions": {
        "relevance": {
          "score": 95,
          "evidence": "切合题意",
          "detail": { "strength": "直接回应问题" }
        },
        "clarity": {
          "score": 90,
          "evidence": "表达清楚",
          "detail": { "strength": "结构紧凑" }
        },
      "overall": { "summary": "首次总结缺少父级闭合" },
      "candidateAnswerText": "不应"进入维度对象",
    "overall": { "summary": "最终有效总结" }
    }`;

    const result = parseAiStructuredObjectResult(malformed, {
      recovery: {
        objectFields: {
          dimensions: ['relevance', 'clarity'],
        },
      },
    });

    expect(result).toMatchObject({
      success: true,
      data: {
        dimensions: {
          relevance: {
            score: 95,
            evidence: '切合题意',
            detail: { strength: '直接回应问题' },
          },
          clarity: {
            score: 90,
            evidence: '表达清楚',
            detail: { strength: '结构紧凑' },
          },
        },
        overall: { summary: '最终有效总结' },
      },
    });
    expect(result.success).toBe(true);
    if (!result.success) {
      throw new Error('Expected malformed nesting recovery to succeed');
    }
    expect(result.warnings).toContain(
      'Recovered nested object field "dimensions" with 2 child fields'
    );
  });

  it('keeps legacy malformed parsing unchanged when recovery is not enabled', () => {
    const malformed =
      '{"dimensions":{"relevance":{"score":95},"overall":{"summary":"嵌套错误"}}';

    const result = parseAiStructuredObjectResult(malformed);

    expect(result).toMatchObject({
      success: true,
      data: {
        dimensions: {},
      },
    });
  });

  it('does not replace valid nested objects when recovery is enabled', () => {
    const result = parseAiStructuredObjectResult(
      JSON.stringify({
        dimensions: {
          relevance: { score: 80 },
        },
      }),
      {
        recovery: {
          objectFields: {
            dimensions: ['relevance'],
          },
        },
      }
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        dimensions: {
          relevance: { score: 80 },
        },
      },
      warnings: [],
    });
  });

  it('recovers declared fields from syntactically valid but misnested JSON only when enabled', () => {
    const result = parseAiStructuredObjectResult(
      JSON.stringify({
        dimensions: {
          relevance: {
            score: 95,
            reliability: {
              score: 85,
              clarity: {
                score: 90,
                overall: { summary: '完整总结' },
                reviewFocus: '优先补齐技术依据',
                priority: 'high',
              },
            },
          },
        },
      }),
      {
        recovery: {
          objectFields: {
            dimensions: ['relevance', 'reliability', 'clarity'],
          },
          recoverMisnestedStrictJson: true,
          rootFields: ['overall', 'reviewFocus', 'priority'],
        },
      }
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        dimensions: {
          relevance: { score: 95 },
          reliability: { score: 85 },
          clarity: { score: 90 },
        },
        overall: { summary: '完整总结' },
        reviewFocus: '优先补齐技术依据',
        priority: 'high',
      },
    });
  });

  it('按任务白名单废弃包含重复键的根字段且默认行为保持不变', () => {
    const raw = `{
      "assessment": {"summary": "评分有效"},
      "nextQuestion": {
        "referenceAnswer": {
          "keyPoints": ["完整要点"],
          "keyPoints": ["覆盖后的标签"]
        }
      }
    }`;

    const protectedResult = parseAiStructuredObjectResult(raw, {
      duplicateKeys: {
        invalidateRootFields: ['assessment', 'nextQuestion'],
      },
    });
    expect(protectedResult).toMatchObject({
      success: true,
      data: {
        assessment: { summary: '评分有效' },
      },
      warnings: [
        'Duplicate JSON key "nextQuestion.referenceAnswer.keyPoints" invalidated root field "nextQuestion"',
      ],
    });
    expect(protectedResult.success && protectedResult.data).not.toHaveProperty(
      'nextQuestion'
    );

    const legacyResult = parseAiStructuredObjectResult(raw);
    expect(legacyResult).toMatchObject({
      success: true,
      data: {
        nextQuestion: {
          referenceAnswer: { keyPoints: ['覆盖后的标签'] },
        },
      },
      warnings: [],
    });
  });

});
