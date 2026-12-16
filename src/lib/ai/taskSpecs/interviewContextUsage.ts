import { estimateTextTokens } from '../estimateTextTokens';
import type { AiQuestionInput } from '../types';
import { INTERVIEW_ANSWER_CONTEXT_INSTRUCTIONS, INTERVIEW_ANSWER_FORMAT_INSTRUCTIONS } from './interviewAnswerInstructions';

/** 中文：本次最终选择的上下文统计；各分项 token 为文本估算，非供应商计费明细。 */
export type InterviewContextUsage = {
  /** 中文：实际包含面试资料。 */ interviewContext: boolean;
  /** 中文：实际包含的短期问答轮数。 */ shortTermTurns: number;
  /** 中文：实际包含的知识资料片段数。 */ knowledgeChunks: number;
  /** 中文：本次知识检索与预算筛选状态；旧记录可能没有此字段。 */
  knowledgeStatus?: 'disabled' | 'not_configured' | 'empty' | 'degraded' | 'budget_excluded' | 'used';
  /** 中文：本次实际发出的上下文详情，旧记录可能没有。 */
  details?: {
    shortTerm: Array<{ question: string; answer?: string }>;
    knowledge: Array<{ content: string; source?: string; score?: number; contextExpanded?: boolean; pageNumber?: number; sectionPath?: string[] }>;
  };
  /** 中文：按相同估算方法统计的输入各部分。 */
  estimatedTokens: {
    system: number;
    question: number;
    interview: number;
    shortTerm: number;
    knowledge: number;
  };
};

/** 中文：在最终上下文选择完成后统计实际发送的文本和来源。 */
export function buildInterviewContextUsage(
  input: AiQuestionInput
): InterviewContextUsage {
  const messages = input.messages ?? [];
  const history = messages.slice(0, input.shortTermMessageCount ?? 0);
  const memory = input.longTermMemory;
  const actualMemory =
    memory &&
    messages[memory.messageIndex]?.content ===
      `Memory context:\n${memory.chunks.join('\n\n')}`
      ? memory.chunks
      : [];
  const estimate = (text: string) => (text ? estimateTextTokens(text) : 0);
  const shortTerm: Array<{ question: string; answer?: string }> = [];
  for (const message of history) {
    if (message.role === 'user') shortTerm.push({ question: message.content });
    else if (message.role === 'assistant' && shortTerm.length)
      shortTerm[shortTerm.length - 1].answer = message.content;
  }
  return {
    details: {
      shortTerm,
      knowledge: actualMemory.map((content, index) => ({
        content,
        ...memory?.details?.[index],
      })),
    },
    interviewContext: Boolean(input.interviewContext?.trim()),
    shortTermTurns: history.filter(message => message.role === 'user').length,
    knowledgeChunks: actualMemory.length,
    estimatedTokens: {
      system: estimate(
        [input.systemPrompt, INTERVIEW_ANSWER_CONTEXT_INSTRUCTIONS, INTERVIEW_ANSWER_FORMAT_INSTRUCTIONS]
          .filter(Boolean)
          .join('\n\n')
      ),
      question: estimate(input.question),
      interview: estimate(input.interviewContext ?? ''),
      shortTerm: history.reduce(
        (total, item) => total + estimate(item.content),
        0
      ),
      knowledge: actualMemory.reduce(
        (total, item) => total + estimate(item),
        0
      ),
    },
  };
}
