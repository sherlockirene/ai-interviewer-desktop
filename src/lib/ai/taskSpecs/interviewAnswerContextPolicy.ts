import { createAiRequestEnvelope } from '../aiRequestEnvelope';
import { resolveAiRequestContextBudget } from '../context/aiContextBudget';
// 面试问答按完整历史轮次选择短期记忆。
import type { AiTaskContextSelectionContext } from '../context/aiTaskContextPolicy';
import type { AiMessage, AiQuestionInput } from '../types';
import { formatCurrentInterviewQuestion, formatInterviewKnowledge } from './formatInterviewKnowledge';

/** 中文：保留当前问题及非短期上下文，再从最近往前选择连续的完整轮次。 */
export const selectInterviewAnswerContext = (
  /** 中文：已按历史、其他上下文、当前问题排列的问答输入。 */ input: AiQuestionInput,
  /** 中文：模型可用输入预算与公共估算工具。 */ context: AiTaskContextSelectionContext
): AiQuestionInput => {
  const messages = input.messages ?? [];
  const count = Math.max(
    0,
    Math.min(messages.length, Math.floor(input.shortTermMessageCount ?? 0))
  );
  const history = messages.slice(0, count);
  const longTerm = input.longTermMemory;
  const memoryIndex = longTerm?.messageIndex;
  const hasMemory =
    memoryIndex !== undefined &&
    memoryIndex >= count &&
    memoryIndex < messages.length - 1 &&
    messages[memoryIndex]?.role === 'user' &&
    messages[memoryIndex]?.content ===
      `Memory context:\n${longTerm?.chunks.join('\n\n')}`;
  const coreMessages = messages
    .slice(count)
    .filter((_, index) => !hasMemory || index + count !== memoryIndex);
  const coreInput = {
    ...input,
    messages: input.messages ? coreMessages.map((message, index) => index === coreMessages.length - 1 && message.role === 'user' && message.content === input.question.trim() ? { ...message, content: formatCurrentInterviewQuestion(message.content) } : message) : undefined,
  };
  const envelope = createAiRequestEnvelope({
    input: coreInput,
    systemPrompt: input.systemPrompt ?? '',
    messagesOverride: coreInput.messages,
  });
  const coreTokens = resolveAiRequestContextBudget({
    messages: envelope.normalizedMessages,
    structuredOutput: 'prompt_only',
    resourcePolicy: { inputBudgetTokens: context.inputBudgetTokens },
  }).estimatedInputTokens;
  const turns: AiMessage[][] = [];
  for (const message of history) {
    if (message.role === 'user' || turns.length === 0) turns.push([message]);
    else turns[turns.length - 1].push(message);
  }
  let remaining = context.inputBudgetTokens - coreTokens;
  const selected: AiMessage[][] = [];
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index];
    const tokens = turn.reduce(
      (total, message) =>
        total +
        context.tools.estimateTokens(message.content) +
        context.tools.estimateTokens(message.role) +
        4,
      0
    );
    if (tokens > remaining) break;
    remaining -= tokens;
    selected.unshift(turn);
  }
  const selectedChunks: string[] = [];
  const selectedDetails: Array<{ source?: string; score?: number; contextExpanded?: boolean; pageNumber?: number; sectionPath?: string[] }> = [];
  if (hasMemory && longTerm) {
    for (const [index, chunk] of longTerm.chunks.entries()) {
      const candidate = formatInterviewKnowledge([...selectedChunks, chunk]);
      const tokens =
        context.tools.estimateTokens(candidate) +
        context.tools.estimateTokens('user') +
        4;
      if (tokens <= remaining) {
        selectedChunks.push(chunk);
        selectedDetails.push(longTerm.details?.[index] ?? {});
      }
    }
  }
  const retainedCore =
    hasMemory && memoryIndex !== undefined && selectedChunks.length
      ? [
          ...coreMessages.slice(0, memoryIndex - count),
          {
            role: 'user' as const,
            content: `Memory context:\n${selectedChunks.join('\n\n')}`,
          },
          ...coreMessages.slice(memoryIndex - count),
        ]
      : coreMessages;
  return {
    ...input,
    messages: input.messages
      ? [...selected.flat(), ...retainedCore]
      : undefined,
    longTermMemory:
      hasMemory && memoryIndex !== undefined && selectedChunks.length
        ? {
            messageIndex:
              selected.reduce((total, turn) => total + turn.length, 0) +
              memoryIndex -
              count,
            chunks: selectedChunks,
            ...(longTerm?.details ? { details: selectedDetails } : {}),
          }
        : undefined,
    shortTermMessageCount: selected.reduce(
      (total, turn) => total + turn.length,
      0
    ),
    contextBudgetReport: {
      removedShortTermTurns: turns.length - selected.length,
      removedLongTermBlocks:
        hasMemory && longTerm
          ? longTerm.chunks.length - selectedChunks.length
          : 0,
    },
  };
};
