import { describe, expect, it } from 'vitest';
import { interpretResumeExtractionResult } from '../../resultInterpreters/interpretResumeExtractionResult';
import type { AiProviderTransportResult } from '../../types';

/** 构造解释器接收的唯一 transport 结果。 */
const resultFrom = (
  /** Provider 返回的原始简历 JSON 或普通文本。 */
  rawText: string,
  /** Provider 传回的 reasoning。 */
  reasoning?: string
): AiProviderTransportResult => ({
  rawText,
  ...(reasoning !== undefined ? { reasoning } : {}),
});

describe('ResumeExtractionService result interpretation', () => {
  it('解析有效 JSON，并将 skills 映射为 coreSkills', () => {
    const result = interpretResumeExtractionResult(
      resultFrom(
        JSON.stringify({
          extractedInfo: { name: '张三', skills: ['React', 'TypeScript'] },
          generatedTitle: '前端工程师@某节跳动',
          compactSummary: '张三，3年前端经验',
          contextPrompt: '候选人张三',
        })
      )
    );

    expect(result.extractedInfo).toEqual({
      name: '张三',
      coreSkills: ['React', 'TypeScript'],
    });
    expect(result.generatedTitle).toBe('前端工程师@某节跳动');
    expect(result.compactSummary).toBe('张三，3年前端经验');
  });

  it('空 extractedInfo 仍保留合法的摘要元数据', () => {
    const result = interpretResumeExtractionResult(
      resultFrom(
        JSON.stringify({
          extractedInfo: {},
          generatedTitle: '候选人简历',
          compactSummary: '候选人简介',
          contextPrompt: '',
        })
      )
    );

    expect(result.extractedInfo).toEqual({});
    expect(result.compactSummary).toBe('候选人简介');
  });

  it('解析嵌套提取包装并去重数组', () => {
    const result = interpretResumeExtractionResult(
      resultFrom(
        JSON.stringify({
          extractedInfo: {
            extractedInfo: {
              skills: ['Lua', 'Lua', 'Python'],
              projects: ['项目A', '项目A'],
            },
          },
          generatedTitle: '候选人简历',
          compactSummary: '简介',
          contextPrompt: '',
        })
      )
    );

    expect(result.extractedInfo.coreSkills).toEqual(['Lua', 'Python']);
    expect(result.extractedInfo.projectExperience).toEqual(['项目A']);
  });

  it('截断响应保留已完成字段并将质量标记为 partial', () => {
    const result = interpretResumeExtractionResult(
      resultFrom(
        '{"extractedInfo":{"name":"张三","location":"北京","coreSkills":["C++"],"strengths":"善于解决复杂问题","education":[{"school":"某大学"}],"targetPosition":"工程师","targetLocation":"北京","projectExperience":[{"projectName":"项目A","projectDescription":"已完成描述"},{"projectName":"项目B"'
      )
    );

    expect(result.extractedInfo).toMatchObject({
      name: '张三',
      projectExperience: [
        { projectName: '项目A', projectDescription: '已完成描述' },
      ],
    });
    expect(result.extractedInfo).not.toHaveProperty('projectName');
    expect(result.quality).toMatchObject({
      state: 'partial',
      corePercentage: 100,
    });
  });

  it('普通文本无法解析时抛出上下文任务 Schema 错误', () => {
    expect(() =>
      interpretResumeExtractionResult(resultFrom('This is not JSON at all'))
    ).toThrowError(
      expect.objectContaining({
        code: 'invalid_ai_result',
        reason: 'invalid_extraction_payload',
        aiTaskPhase: 'task_schema',
      })
    );
  });

  it('保留 transport 层 reasoning，不从 answer 字段读取', () => {
    const result = interpretResumeExtractionResult(
      resultFrom(
        JSON.stringify({
          extractedInfo: { name: '张三' },
          generatedTitle: '候选人简历',
          compactSummary: '简介',
          contextPrompt: '',
        }),
        '先识别候选人技能。'
      )
    );

    expect(result.reasoning).toBe('先识别候选人技能。');
  });
});
