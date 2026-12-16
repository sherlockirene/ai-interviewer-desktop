// buildInterviewAnswerTaskInput assembles context and request metadata for interview-answer tasks.
import type { AiQuestionInput } from 'lib/ai/types';
import {
  formatSection,
  normalizeShortTermEntries,
} from 'lib/memory/context/contextSectionFormatter';
import type { MemorySearchStatus } from 'lib/memory/contracts/MemoryProvider';
import type {
  AiTaskPreparationDeps,
  BuildAiRequestLogStateResult,
} from './aiRequestFlowTypes';
import {
  buildAiRequestLogState,
  buildShortTermEntries,
  collectShortTermEntries,
} from './aiRequestLogState';
import { buildInterviewAnswerRequestMeta } from './aiRequestMeta';
import { readShortTermHistory } from './readShortTermHistory';

export type InterviewAnswerTaskInput = {
  prompt: string;
  structuredInput: AiQuestionInput;
  requestMetadata: BuildAiRequestLogStateResult['requestMetadata'];
  requestLogBase: BuildAiRequestLogStateResult['requestLogBase'];
  buildPromptDigestMeta: BuildAiRequestLogStateResult['buildPromptDigestMeta'];
  longTermBlockCount: number;
  /** 中文：只记录是否降级，不把原始失败原因暴露给回答或页面。 */
  memorySearchStatus?: MemorySearchStatus;
};

/**
 * Assembles the scene-specific interview-answer task input before execution.
 */
export const buildInterviewAnswerTaskInput = async (
  deps: AiTaskPreparationDeps,
  question: string,
  aiInput?: AiQuestionInput
): Promise<InterviewAnswerTaskInput> => {
  const memoryConfig = deps.getMemoryConfig();
  deps.logger.debug('memory.build.input', {
    cardId: deps.cardId,
    question,
    memoryConfig,
  });
  const shortTerm = memoryConfig.shortTermEnabled
    ? deps.sessionId &&
      deps.cardId &&
      deps.interviewCardRepository.getBeforeForContext
      ? collectShortTermEntries(
          await readShortTermHistory(
            deps.interviewCardRepository.getBeforeForContext(
              deps.sessionId,
              deps.cardId,
              memoryConfig.shortTermN
            )
          ).catch(() => {
            deps.logger.warn('memory.short_term.degraded', {
              cardId: deps.cardId,
            });
            try {
              deps.onShortTermMemoryDegraded?.();
            } catch {
              /* 通知失败不能阻断提问。 */
            }
            try {
              return (
                deps.interviewCardRepository.getSafeBeforeForFallback?.(
                  deps.sessionId as string,
                  deps.cardId as string,
                  memoryConfig.shortTermN
                ) ?? []
              );
            } catch {
              return [];
            }
          })
        )
      : buildShortTermEntries(
          deps.interviewCardRepository,
          deps.cardId,
          memoryConfig.shortTermN
        )
    : [];
  deps.logger.debug('memory.build.short_term', {
    cardId: deps.cardId,
    shortTermCount: shortTerm.length,
    shortTermEntries: shortTerm.map(e => ({
      question: e.question.slice(0, 50),
      hasAnswer: !!e.answer,
    })),
  });
  const aiTimeoutMs = deps.getAiRequestTimeoutMs();
  const { requestMetadata, requestLogBase, buildPromptDigestMeta } =
    buildAiRequestLogState({
      deps,
      memoryConfig,
      shortTermCount: shortTerm.length,
      timeoutMs: aiTimeoutMs,
    });

  let prompt = question;
  let contextStatus: 'success' | 'error' = 'success';
  let longTermBlockCount = 0;
  let longTermChunks: string[] = [];
  let longTermDetails: Array<{ source?: string; score?: number; contextExpanded?: boolean; pageNumber?: number; sectionPath?: string[] }> = [];
  let longTermDegradedReason: string | null = null;
  let structuredInput: AiQuestionInput = {
    question: question.trim(),
    ...(deps.getSystemPrompt ? { systemPrompt: deps.getSystemPrompt() } : {}),
  };

  const contextStart = Date.now();
  deps.logger.info('context.assemble.start', {
    ...requestMetadata,
    status: 'start',
  });

  try {
    const assembleParams = {
      question,
      shortTermEntries: shortTerm,
      memoryProvider: deps.memoryProvider,
      shortTermEnabled: memoryConfig.shortTermEnabled,
      longTermEnabled: memoryConfig.longTermEnabled,
      shortTermN: memoryConfig.shortTermN,
      longTermTopK: memoryConfig.longTermTopK,
      knowledgeBaseIds: memoryConfig.knowledgeBaseIds,
      metadata: {
        requestId: deps.requestId,
        cardId: deps.cardId,
        longTermTimeoutMs: 1500,
        allowLongTermConfigurationFallback: true,
        setLongTermBlockCount: (count: number) => {
          longTermBlockCount = count;
        },
        setLongTermDetails: (
          details: Array<{ source?: string; score?: number; contextExpanded?: boolean; pageNumber?: number; sectionPath?: string[] }>
        ) => {
          longTermDetails = details;
        },
        setLongTermChunks: (chunks: string[]) => {
          longTermChunks = [...chunks];
        },
        setLongTermDegradedReason: (reason: string) => {
          longTermDegradedReason = reason;
        },
      },
    };
    deps.logger.debug('memory.assemble.params', {
      cardId: deps.cardId,
      shortTermEnabled: assembleParams.shortTermEnabled,
      shortTermN: assembleParams.shortTermN,
      shortTermEntriesCount: assembleParams.shortTermEntries.length,
      hasAssembleAsMessages: !!deps.contextAssembler.assembleAsMessages,
    });
    if (deps.contextAssembler.assembleAsMessages) {
      const assembled =
        await deps.contextAssembler.assembleAsMessages(assembleParams);
      prompt = assembled.messages
        .map(m => `${m.role}: ${m.content}`)
        .join('\n');
      structuredInput = {
        question: assembled.question,
        messages: assembled.messages,
        shortTermMessageCount: normalizeShortTermEntries(shortTerm).reduce(
          (count, entry) => count + 1 + (entry.answer ? 1 : 0),
          0
        ),
      };
      const memoryIndex = structuredInput.shortTermMessageCount ?? 0;
      const expectedMemory = `Memory context:\n${longTermChunks.join('\n\n')}`;
      if (
        longTermChunks.length &&
        assembled.messages[memoryIndex]?.content === expectedMemory
      ) {
        structuredInput.longTermMemory = {
          messageIndex: memoryIndex,
          chunks: longTermChunks,
          details: longTermDetails,
        };
      }
    } else if (deps.contextAssembler.assembleStructured) {
      const assembled =
        await deps.contextAssembler.assembleStructured(assembleParams);
      prompt = assembled.prompt;
      structuredInput = {
        question: assembled.question,
        ...(assembled.context ? { context: assembled.context } : {}),
      };
    } else {
      prompt = await deps.contextAssembler.assemble(assembleParams);
      structuredInput = buildAiQuestionInput(question, prompt);
    }
  } catch {
    contextStatus = 'error';
    prompt = question;
  } finally {
    const contextDurationMs = Date.now() - contextStart;
    deps.logger.info('context.assemble.end', {
      ...requestMetadata,
      durationMs: contextDurationMs,
      status: contextStatus,
    });
  }

  if (longTermDegradedReason) {
    try {
      deps.onMemorySearchDegraded?.({ reason: longTermDegradedReason });
    } catch {
      // 中文：通知故障不能阻止面试问题发送。
    }
  }

  const interviewContext = deps.getInterviewContext?.();
  if (interviewContext?.enabled && interviewContext.promptContext?.trim()) {
    structuredInput = {
      ...structuredInput,
      interviewContext: interviewContext.promptContext.trim(),
    };
  }

  if (aiInput) {
    structuredInput = {
      ...structuredInput,
      ...aiInput,
      ...(aiInput.messages ? { shortTermMessageCount: undefined } : {}),
      ...(aiInput.messages ? { longTermMemory: undefined } : {}),
      question: aiInput.question.trim() || question.trim(),
    };
  }

  structuredInput = {
    ...structuredInput,
    ...(structuredInput.systemPrompt !== undefined
      ? { systemPrompt: structuredInput.systemPrompt }
      : deps.getSystemPrompt
        ? { systemPrompt: deps.getSystemPrompt() }
        : {}),
    requestMeta: buildInterviewAnswerRequestMeta({
      sessionId: deps.sessionId,
      requestId: deps.requestId,
      cardId: deps.cardId,
      groupId: deps.groupId,
    }),
  };

  return {
    prompt,
    structuredInput,
    requestMetadata,
    requestLogBase,
    buildPromptDigestMeta,
    longTermBlockCount,
    ...(longTermDegradedReason
      ? { memorySearchStatus: 'degraded' as const }
      : {}),
  };
};

const buildAiQuestionInput = (
  question: string,
  prompt: string
): AiQuestionInput => {
  const trimmedQuestion = question.trim();
  const currentQuestionSection = formatSection(
    'Current question',
    trimmedQuestion
  );

  if (prompt === currentQuestionSection) {
    return {
      question: trimmedQuestion,
    };
  }

  const suffix = `\n\n${currentQuestionSection}`;
  if (prompt.endsWith(suffix)) {
    const context = prompt.slice(0, -suffix.length).trim();
    return {
      question: trimmedQuestion,
      context: context.length > 0 ? context : undefined,
    };
  }

  return {
    question: trimmedQuestion,
    context: prompt,
  };
};
