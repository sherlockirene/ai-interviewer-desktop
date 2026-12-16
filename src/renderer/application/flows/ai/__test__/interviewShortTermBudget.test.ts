import { formatCurrentInterviewQuestion, formatInterviewKnowledge } from 'lib/ai/taskSpecs/formatInterviewKnowledge';
// 面试问答短期记忆的真实任务预算准备回归。
import { describe, expect, it } from 'vitest';
import { createInterviewAnswerTaskSpec } from 'lib/ai/taskSpecs/interviewAnswerTaskSpec';
import { prepareAiTaskRequest } from '../aiTaskRequestPreparation';
import { createAiRequestEnvelope } from 'lib/ai/aiRequestEnvelope';
import { resolveAiRequestContextBudget } from 'lib/ai/context/aiContextBudget';

describe('面试问答短期记忆预算', () => {
  it('预算不足时优先保留最近问答，再按检索顺序保留完整资料条目', () => {
    const spec = createInterviewAnswerTaskSpec();
    const result = prepareAiTaskRequest({
      spec,
      input: {
        question: '当前问题', shortTermMessageCount: 2,
        longTermMemory: { messageIndex: 2, chunks: ['高相关资料', '较长资料'.repeat(300)] },
        messages: [
          { role: 'user', content: '前题' }, { role: 'assistant', content: '摘要' },
          { role: 'user', content: `Memory context:\n高相关资料\n\n${'较长资料'.repeat(300)}` },
          { role: 'user', content: '当前问题' },
        ],
      },
      resourcePolicy: { inputBudgetTokens: 300 },
    });
    expect(result.messages?.map(message => message.content)).toEqual(['前题', '摘要', formatInterviewKnowledge(['高相关资料']), formatCurrentInterviewQuestion('当前问题')]);
    expect(result.contextBudgetReport).toMatchObject({ removedLongTermBlocks: 1, removedShortTermTurns: 0 });
  });
  it('资料边界不匹配时不误删用户输入或把它当作可裁剪资料', () => {
    const result = prepareAiTaskRequest({
      spec: createInterviewAnswerTaskSpec(),
      input: { question: '当前', shortTermMessageCount: 0,
        longTermMemory: { messageIndex: 0, chunks: ['误导资料'] },
        messages: [{ role: 'user', content: '用户正文' }, { role: 'user', content: '当前' }],
      }, resourcePolicy: { inputBudgetTokens: 1000 },
    });
    expect(result.messages?.map(message => message.content)).toEqual(['用户正文', formatCurrentInterviewQuestion('当前')]);
    expect(result.contextBudgetReport?.removedLongTermBlocks).toBe(0);
    expect(result).not.toHaveProperty('longTermMemory');
  });
  it('实际完整请求可放入窗口时不会因重复计算当前问题而被误拒绝', () => {
    const spec = createInterviewAnswerTaskSpec();
    const question = '上下文窗口预算计算'.repeat(40);
    const input = { question, messages: [{ role: 'user' as const, content: question }], shortTermMessageCount: 0 };
    const raw = spec.composeRequest(input);
    const envelope = createAiRequestEnvelope({ input: raw, systemPrompt: '', messagesOverride: raw.messages });
    const { estimatedInputTokens } = resolveAiRequestContextBudget({
      messages: envelope.normalizedMessages, outputJsonSchema: raw.outputJsonSchema,
      structuredOutput: 'prompt_only', resourcePolicy: { generationLimitScope: 'total' },
    });
    expect(() => prepareAiTaskRequest({ spec, input, resourcePolicy: {
      inputBudgetTokens: estimatedInputTokens, generationLimitScope: 'total',
    } })).not.toThrow();
  });
  it('预算不足时从最早的完整问答开始裁剪，保留最新问答和当前问题', () => {
    const input = {
      question: '当前问题',
      systemPrompt: '保持简洁',
      shortTermMessageCount: 4,
      messages: [
        { role: 'user' as const, content: '旧问题'.repeat(100) },
        { role: 'assistant' as const, content: '旧回答'.repeat(100) },
        { role: 'user' as const, content: '新问题' },
        { role: 'assistant' as const, content: '新回答' },
        { role: 'user' as const, content: '当前问题' },
      ],
    };
    const result = prepareAiTaskRequest({
      spec: createInterviewAnswerTaskSpec(), input,
      resourcePolicy: { inputBudgetTokens: 300 },
    });
    expect(result.messages?.map(message => message.content)).toEqual(['新问题', '新回答', formatCurrentInterviewQuestion('当前问题')]);
  });

  it('当前问题本身超过预算时拒绝请求而不截断', () => {
    expect(() => prepareAiTaskRequest({
      spec: createInterviewAnswerTaskSpec(),
      input: { question: '当前问题'.repeat(100), shortTermMessageCount: 0 },
      resourcePolicy: { inputBudgetTokens: 10 },
    })).toThrow(expect.objectContaining({ code: 'ai_context_budget_exceeded' }));
  });
  it('包含真实输出指令和 Schema 的最终预算核验也能保留最新问答', () => {
    const result = prepareAiTaskRequest({
      spec: createInterviewAnswerTaskSpec(),
      input: { question: '当前问题', systemPrompt: '简洁回答', shortTermMessageCount: 4,
        messages: [
          { role: 'user', content: '旧问题'.repeat(300) },
          { role: 'assistant', content: '旧回答'.repeat(300) },
          { role: 'user', content: '新问题' },
          { role: 'assistant', content: '新回答' },
          { role: 'user', content: '当前问题' },
        ] },
      resourcePolicy: { inputBudgetTokens: 800, generationLimitScope: 'total', maxOutputTokens: 100 },
    });
    expect(result.messages?.map(message => message.content)).toEqual(['新问题', '新回答', formatCurrentInterviewQuestion('当前问题')]);
    expect(result.resourcePolicy?.estimatedInputTokens).toBeLessThanOrEqual(800);
    expect(result).not.toHaveProperty('shortTermMessageCount');
  });
  it('无答案的问题单独成轮并保留长期记忆内容', () => {
    const result = prepareAiTaskRequest({
      spec: createInterviewAnswerTaskSpec(),
      input: { question: '当前', shortTermMessageCount: 3, messages: [
        { role: 'user', content: '旧问题'.repeat(120) },
        { role: 'assistant', content: '旧回答'.repeat(120) },
        { role: 'user', content: '尚未回答的问题' },
        { role: 'user', content: 'Memory context: 检索资料' },
        { role: 'user', content: '当前' },
      ] },
      resourcePolicy: { inputBudgetTokens: 250 },
    });
    expect(result.messages?.map(message => message.content)).toEqual([
      '尚未回答的问题', 'Memory context: 检索资料', formatCurrentInterviewQuestion('当前'),
    ]);
  });
});
