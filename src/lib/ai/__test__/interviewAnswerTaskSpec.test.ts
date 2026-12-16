import { describe, expect, it } from 'vitest';

import { createInterviewAnswerTaskSpec } from '../taskSpecs/interviewAnswerTaskSpec';

/** 测试用的 Provider 原始问答结果。 */
const transportResult = (rawText: string) => ({
  rawText,
});

/** 从 QA 结果契约读取完整结果，保持测试只经过统一契约入口。 */
const resolveAnswer = (rawText: string) => {
  const resultContract = createInterviewAnswerTaskSpec().resultContract;
  if (!resultContract) {
    throw new Error('QA result contract is required in this test.');
  }
  return resultContract.resolve(transportResult(rawText)).result;
};

describe('interview answer task spec quality contract', () => {
  it('要求模型生成完整字段，但接收完整度仍由质量契约判断', () => {
    const spec = createInterviewAnswerTaskSpec();
    const request = spec.composeRequest({ question: '介绍一下你自己' });

    expect(request.outputJsonSchema).toMatchObject({
      type: 'object',
      required: ['summary', 'keyPoints', 'explanation'],
      properties: {
        summary: { type: 'string' },
        keyPoints: { type: 'array', items: { type: 'string' } },
        explanation: { type: 'string' },
      },
    });
  });

  it.each([
    { summary: '有效摘要' },
    { summary: '有效摘要', explanation: '有效解释' },
    { summary: '有效摘要', keyPoints: ['有效要点'] },
  ])('生成必需字段不影响接收缺字段的有效结果：%j', payload => {
    const resolution = createInterviewAnswerTaskSpec().resultContract.resolve(
      transportResult(JSON.stringify(payload))
    );
    expect(resolution.state).toBe('partial');
    expect(resolution.result.summary).toBe('有效摘要');
  });

  it('完整问答结果为 complete', () => {
    const result = resolveAnswer(
      JSON.stringify({
        summary: '候选人具备相关经验',
        keyPoints: ['五年经验'],
        explanation: '能够结合项目说明经验。',
      })
    );

    expect(result).toMatchObject({
      summary: '候选人具备相关经验',
      keyPoints: ['五年经验'],
      explanation: '能够结合项目说明经验。',
      quality: expect.objectContaining({
        state: 'complete',
        corePercentage: 100,
      }),
    });
  });

  it('只有有效摘要时返回 partial，不把缺失字段判为失败', () => {
    const result = resolveAnswer(JSON.stringify({ summary: '有效摘要' }));

    expect(result).toMatchObject({
      summary: '有效摘要',
      keyPoints: [],
      explanation: '',
      quality: expect.objectContaining({ state: 'partial' }),
    });
  });

  it('取消时从未闭合的 QA JSON 中恢复已收到的有效字段', () => {
    // Provider 在取消前累计的原始文本，根对象和 explanation 尚未闭合。
    const accumulatedRawText =
      '{"summary":"C++是一种强大的、通用的编程语言，它结合了C语言的效率和面向对象编程的特性。",' +
      '"keyPoints":["支持面向对象编程 (OOP)","提供高性能的底层控制","广泛应用于系统编程、游戏开发等领域",';

    const resultContract = createInterviewAnswerTaskSpec().resultContract;
    if (!resultContract) {
      throw new Error('QA result contract is required in this test.');
    }
    const recovered = resultContract.recoverPartial?.({
      // rawText 是传输层累计的、可能未闭合的 Provider 原文。
      rawText: accumulatedRawText,
    })?.result;

    expect(recovered).toMatchObject({
      summary: 'C++是一种强大的、通用的编程语言，它结合了C语言的效率和面向对象编程的特性。',
      keyPoints: [
        '支持面向对象编程 (OOP)',
        '提供高性能的底层控制',
        '广泛应用于系统编程、游戏开发等领域',
      ],
      explanation: '',
      quality: expect.objectContaining({ state: 'partial' }),
    });
  });

  it('混合无效字段时只保留可显示内容', () => {
    const result = resolveAnswer(
      JSON.stringify({
        summary: '  ',
        keyPoints: ['有效关键点', '', 42, null],
        explanation: 42,
      })
    );

    expect(result).toMatchObject({
      summary: '',
      keyPoints: ['有效关键点'],
      explanation: '',
      quality: expect.objectContaining({ state: 'partial' }),
      qualityDiagnostics: expect.objectContaining({
        acceptedPaths: expect.arrayContaining(['keyPoints[0]']),
        rejectedPaths: expect.arrayContaining([
          expect.objectContaining({ path: 'summary', reason: 'empty_string' }),
          expect.objectContaining({ path: 'explanation', reason: 'invalid_type' }),
        ]),
      }),
    });
  });

  it('完全没有有效字段时继续走原有空结果错误', () => {
    expect(() =>
      resolveAnswer(JSON.stringify({ summary: ' ', keyPoints: [], explanation: null }))
    ).toThrow(expect.objectContaining({ code: 'invalid_ai_result' }));
  });
});
