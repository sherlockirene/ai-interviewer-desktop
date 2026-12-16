// 公共请求准备对完整文本、Schema 和自动运行窗口的核验测试。
import { describe, expect, it } from 'vitest';
import { prepareAiTaskRequest } from '../aiTaskRequestPreparation';
import type { AiQuestionInput, AiProviderTransportResult } from 'lib/ai/types';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';

/** 中文：完整请求格式由真实 TaskSpec 组装，测试不另写预算算法。 */
const spec: AiTaskSpec<
  AiQuestionInput,
  AiQuestionInput,
  AiProviderTransportResult,
  string
> = {
  taskType: 'interview-answer',
  composeRequest: input => ({
    ...input,
    taskInstructions: '仅返回答案',
    outputJsonSchema: {
      type: 'object',
      properties: { answer: { type: 'string' } },
    },
  }),
  resultContract: {
    resolve: raw => ({ state: 'complete', result: raw.rawText }),
  },
};

describe('完整请求生成预算准备', () => {
  it('自动运行窗口按实际请求申请，而不是直接申请模型最大窗口', () => {
    const prepared = prepareAiTaskRequest({
      spec,
      input: { question: '问题' },
      resourcePolicy: {
        maxOutputTokens: 1024,
        generationLimitScope: 'total',
        contextWindowLimitTokens: 128000,
        inputBudgetTokens: 126720,
      },
    });
    expect(prepared.resourcePolicy?.contextWindowTokens).toBeGreaterThan(1280);
    expect(prepared.resourcePolicy?.contextWindowTokens).toBeLessThan(2000);
    expect(prepared.resourcePolicy?.maxOutputTokens).toBe(1024);
  });

  it('正文很短但系统指令、历史及 Schema 超限时，发送前明确失败', () => {
    expect(() =>
      prepareAiTaskRequest({
        spec,
        input: {
          question: '短问题',
          systemPrompt: '很长指令'.repeat(100),
          messages: [
            { role: 'system', content: '历史指令'.repeat(100) },
            { role: 'user', content: '短问题' },
          ],
        },
        resourcePolicy: {
          maxOutputTokens: 100,
          generationLimitScope: 'total',
          inputBudgetTokens: 100,
          contextWindowLimitTokens: 1000,
        },
      })
    ).toThrow(expect.objectContaining({ code: 'ai_context_budget_exceeded' }));
  });

  it('可选上下文由 TaskSpec 舍弃，核心正文不静默截断', () => {
    const budgetSpec = {
      ...spec,
      contextPolicy: {
        selectInput: (
          input: AiQuestionInput,
          context: { inputBudgetTokens: number }
        ) =>
          context.inputBudgetTokens < 150
            ? { ...input, context: undefined }
            : input,
      },
    };
    const prepared = prepareAiTaskRequest({
      spec: budgetSpec,
      input: { question: '核心问题', context: '背景说明'.repeat(50) },
      resourcePolicy: {
        maxOutputTokens: 100,
        generationLimitScope: 'total',
        inputBudgetTokens: 200,
      },
    });
    expect(prepared.question).toBe('核心问题');
    expect(prepared.context).toBeUndefined();
  });
});
