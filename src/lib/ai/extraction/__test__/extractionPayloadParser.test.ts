import { describe, expect, it } from 'vitest';

import { parseExtractionPayload } from '../extractionPayloadParser';

describe('parseExtractionPayload', () => {
  it('只从统一 rawText 读取提取任务 payload', () => {
    const result = parseExtractionPayload({
      rawText: JSON.stringify({
        extractedInfo: { company: '极光科技' },
        generatedTitle: '岗位',
      }),
    });

    expect(result).toEqual({
      payload: {
        extractedInfo: { company: '极光科技' },
        generatedTitle: '岗位',
      },
      sourceField: 'rawText',
    });
  });

  it('公共解析器保留 QA 对象并交由任务解释器判断语义', () => {
    const result = parseExtractionPayload({
      rawText: JSON.stringify({
        generatedTitle: '外层标题',
        compactSummary: '外层摘要',
        explanation: JSON.stringify({
          payload: {
            job: {
              title: '工业软件工程师',
              skills: ['C++', '工业自动化'],
            },
          },
          generatedTitle: '工业软件工程师@某公司',
          compactSummary: '招聘工业软件工程师',
          contextPrompt: '岗位：工业软件工程师',
        }),
      }),
    });

    expect(result).toEqual({
      payload: {
        generatedTitle: '外层标题',
        compactSummary: '外层摘要',
        explanation: JSON.stringify({
          payload: {
            job: {
              title: '工业软件工程师',
              skills: ['C++', '工业自动化'],
            },
          },
          generatedTitle: '工业软件工程师@某公司',
          compactSummary: '招聘工业软件工程师',
          contextPrompt: '岗位：工业软件工程师',
        }),
      },
      sourceField: 'rawText',
    });
  });

  it('保留只有上下文摘要的可恢复对象', () => {
    const result = parseExtractionPayload({
      rawText: JSON.stringify({
        generatedTitle: '候选人简历',
        compactSummary: '候选人具备平台工程经验',
        contextPrompt: '',
      }),
    });

    expect(result?.payload).toEqual({
      generatedTitle: '候选人简历',
      compactSummary: '候选人具备平台工程经验',
      contextPrompt: '',
    });
  });

  it('从截断 rawText 恢复已完成的简历字段并标记 partial', () => {
    const result = parseExtractionPayload({
      rawText:
        '{"extractedInfo":{"name":"张三","projectExperience":[{"projectName":"项目A"},{"projectName":"项目B',
    });

    expect(result).toMatchObject({
      partial: true,
      payload: {
        extractedInfo: {
          name: '张三',
          projectExperience: [{ projectName: '项目A' }],
        },
      },
    });
  });
});
