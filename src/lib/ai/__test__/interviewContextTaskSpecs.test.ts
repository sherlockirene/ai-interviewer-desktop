// Tests for interview-context extraction task specifications.

import { describe, expect, it } from 'vitest';
import {
  INTERVIEW_CONTEXT_JOB_OUTPUT_JSON_SCHEMA,
  INTERVIEW_CONTEXT_RESUME_OUTPUT_JSON_SCHEMA,
  createInterviewContextJobTaskSpec,
  createInterviewContextResumeTaskSpec,
} from '../taskSpecs/interviewContextTaskSpecs';
import { buildJobExtractionPrompt } from '../extraction/prompts/jobPrompt';
import { buildResumeExtractionPrompt } from '../extraction/prompts/resumePrompt';

describe('interviewContextTaskSpecs', () => {
  it('builds resume extraction request metadata from session context', () => {
    const spec = createInterviewContextResumeTaskSpec();

    expect(spec.taskType).toBe('interview-context-resume');
    expect(spec.promptContractVersion).toBe('interview-context-resume-v2');
    expect(
      spec.composeRequest({
        text: '简历原文',
        sessionId: 'session-1',
        requestMeta: {
          groupId: 'interview-context:session-1:1',
          cancelPolicy: 'parallel',
        },
      })
    ).toMatchObject({
      question: buildResumeExtractionPrompt('简历原文'),
      requestMeta: {
        taskType: 'interview-context-resume',
        scopeKey: 'interview-context-resume:session-1',
        groupId: 'interview-context:session-1:1',
        cancelPolicy: 'parallel',
      },
      resourcePolicy: { latencyClass: 'background' },
      outputJsonSchema: INTERVIEW_CONTEXT_RESUME_OUTPUT_JSON_SCHEMA,
    });
  });

  it('builds job extraction request metadata from session context', () => {
    const spec = createInterviewContextJobTaskSpec();

    expect(spec.taskType).toBe('interview-context-job');
    expect(spec.promptContractVersion).toBe('interview-context-job-v2');
    expect(
      spec.composeRequest({
        text: '岗位原文',
        sessionId: 'session-2',
        requestMeta: {
          groupId: 'interview-context:session-2:1',
        },
      })
    ).toMatchObject({
      question: buildJobExtractionPrompt('岗位原文'),
      requestMeta: {
        taskType: 'interview-context-job',
        scopeKey: 'interview-context-job:session-2',
        groupId: 'interview-context:session-2:1',
        cancelPolicy: 'supersede',
      },
      resourcePolicy: { latencyClass: 'background' },
      outputJsonSchema: INTERVIEW_CONTEXT_JOB_OUTPUT_JSON_SCHEMA,
    });
  });

  it('简历和岗位原文都是不可拆分输入，预算不足时不发送残缺文档', () => {
    const resumeSpec = createInterviewContextResumeTaskSpec();
    const jobSpec = createInterviewContextJobTaskSpec();
    const context = {
      inputBudgetTokens: 2,
      tools: {
        estimateTokens: (text: string) => text.length,
        assertWithinBudget: (text: string, budgetTokens: number) => {
          if (text.length > budgetTokens) throw new Error('budget_exceeded');
          return text.length;
        },
        selectWithinBudget: <T>(items: readonly T[]) => items,
      },
    };

    expect(() =>
      resumeSpec.contextPolicy?.selectInput({ text: '完整简历原文' }, context)
    ).toThrow('budget_exceeded');
    expect(() =>
      jobSpec.contextPolicy?.selectInput({ text: '完整岗位原文' }, context)
    ).toThrow('budget_exceeded');
  });

  it('上下文 Prompt 只要求模型返回可选摘要，不再生成内部 contextPrompt', () => {
    const prompts = [
      buildResumeExtractionPrompt('简历原文'),
      buildJobExtractionPrompt('岗位原文'),
    ];

    for (const prompt of prompts) {
      expect(prompt).toContain('"compactSummary"');
      expect(prompt).not.toContain('"contextPrompt"');
    }
  });

  it('上下文输出 Schema 不强制展示元数据字段', () => {
    const schemas = [
      INTERVIEW_CONTEXT_RESUME_OUTPUT_JSON_SCHEMA,
      INTERVIEW_CONTEXT_JOB_OUTPUT_JSON_SCHEMA,
    ] as const;

    for (const schema of schemas) {
      const properties = schema.properties as Record<string, unknown>;
      const required = Array.isArray(schema.required) ? schema.required : [];

      expect(properties).not.toHaveProperty('contextPrompt');
      expect(required).not.toContain('contextPrompt');
      expect(required).not.toContain('compactSummary');
      expect(required).not.toContain('generatedTitle');
      expect(required).not.toContain('extractedInfo');
    }
  });

  it('简历原始结果通过简历 resultContract 解释并保留质量结果', () => {
    const resultContract = createInterviewContextResumeTaskSpec().resultContract;
    expect(resultContract).toBeDefined();

    const result = resultContract?.resolve({
      /** Provider 返回的简历字段；仅提供姓名用于验证 partial 结果。 */
      rawText: JSON.stringify({ name: '张三' }),
    }).result;

    expect(result).toMatchObject({
      extractedInfo: { name: '张三' },
      quality: { state: 'partial' },
    });
  });

  it('简历截断原文通过 resultContract 恢复已完成字段', () => {
    const resultContract = createInterviewContextResumeTaskSpec().resultContract;
    expect(resultContract).toBeDefined();

    const result = resultContract?.recoverPartial?.({
      /** 取消前已收到姓名，但 JSON 根对象尚未闭合。 */
      rawText: '{"name":"张三"',
    })?.result;

    expect(result).toMatchObject({
      extractedInfo: { name: '张三' },
      quality: { state: 'partial' },
    });
  });

  it('岗位原始结果通过岗位 resultContract 解释并生成本地摘要', () => {
    const resultContract = createInterviewContextJobTaskSpec().resultContract;
    expect(resultContract).toBeDefined();

    const result = resultContract?.resolve({
      /** Provider 返回的岗位字段；仅提供职位用于验证有效内容保留。 */
      rawText: JSON.stringify({ position: '前端工程师' }),
    }).result;

    expect(result).toMatchObject({
      extractedInfo: { position: '前端工程师' },
      compactSummary: '招聘前端工程师',
      quality: { state: 'partial' },
    });
  });
});
