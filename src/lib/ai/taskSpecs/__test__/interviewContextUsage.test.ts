import { describe, expect, it } from 'vitest';
import { buildInterviewContextUsage } from '../interviewContextUsage';

describe('面试上下文用量', () => {
  it('按预算裁剪后消息和资料统计，不混入已删除内容', () => {
    const result = buildInterviewContextUsage({ question: '问题', systemPrompt: '规则', interviewContext: '简历', shortTermMessageCount: 2, messages: [{role:'user',content:'上一题'}, {role:'assistant',content:'上一答'}, {role:'user',content:'Memory context:\n资料一'}, {role:'user',content:'问题'}], longTermMemory: {messageIndex: 2, chunks:['资料一']} });
    expect(result.shortTermTurns).toBe(1);
    expect(result.knowledgeChunks).toBe(1);
    expect(result.interviewContext).toBe(true);
    expect(Object.values(result.estimatedTokens).reduce((a,b)=>a+b,0)).toBeGreaterThan(0);
  });
});

it('不把未进入消息的候选资料算入知识片段', () => {
  const result = buildInterviewContextUsage({ question: '问题', messages: [{role:'user',content:'问题'}], longTermMemory: {messageIndex: 0, chunks:['未发送']} });
  expect(result.knowledgeChunks).toBe(0);
  expect(result.estimatedTokens.knowledge).toBe(0);
});

it('预算不足时只统计保留的历史与资料', async () => {
  const { selectInterviewAnswerContext } = await import('../interviewAnswerContextPolicy');
  const { createAiContextBudgetTools } = await import('../../context/aiContextBudget');
  const selected = selectInterviewAnswerContext({
    question:'现在的问题', shortTermMessageCount:2,
    messages:[{role:'user',content:'上一问题'}, {role:'assistant',content:'上一答案'}, {role:'user',content:'Memory context:\n长资料'}, {role:'user',content:'现在的问题'}],
    longTermMemory:{messageIndex:2,chunks:['长资料']},
  }, {inputBudgetTokens:50,tools:createAiContextBudgetTools()});
  const usage = buildInterviewContextUsage(selected);
  expect(usage.shortTermTurns).toBe(0);
  expect(usage.knowledgeChunks).toBe(0);
});

it('记录实际发送的问答和知识正文，过滤未选中的片段', () => {
  const usage = buildInterviewContextUsage({
    question: '当前问题', shortTermMessageCount: 2,
    messages: [{ role: 'user', content: '上个问题' }, { role: 'assistant', content: '上个回答' }, { role: 'user', content: 'Memory context:\n知识正文' }, { role: 'user', content: '当前问题' }],
    longTermMemory: { messageIndex: 2, chunks: ['知识正文'] },
  });
  expect(usage.details).toEqual({
    shortTerm: [{ question: '上个问题', answer: '上个回答' }],
    knowledge: [{ content: '知识正文' }],
  });
});

it('裁剪知识片段时保留对应来源，不把被丢弃片段的来源错配', async () => {
  const { selectInterviewAnswerContext } = await import('../interviewAnswerContextPolicy');
  const selected = selectInterviewAnswerContext({
    question: 'q', messages: [{role:'user',content:'Memory context:\n很长的资料\n\n短'}, {role:'user',content:'q'}],
    longTermMemory: { messageIndex: 0, chunks: ['很长的资料', '短'], details: [{source:'长文'}, {source:'短文',score:0.81234,pageNumber:7,sectionPath:['原理']}]  },
  }, { inputBudgetTokens: 220, tools: { estimateTokens: (text: string) => text.includes('很长的资料') ? 1000 : text.length } } as never);
  expect(buildInterviewContextUsage(selected).details?.knowledge).toEqual([{content:'短',source:'短文',score:0.81234,pageNumber:7,sectionPath:['原理']}]);
});
