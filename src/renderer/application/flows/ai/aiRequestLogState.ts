// aiRequestLogState builds short-term entries and logging metadata for AI requests.
import type { ShortTermEntry } from 'lib/memory/contracts/ContextAssembler';
import type { InterviewCardRepository } from '../../cards/InterviewCardRepository';
import type { InterviewCardSnapshot } from '../../cards/InterviewCardSnapshot';
import type { MemoryConfig } from '../../state/interviewState';
import type {
  AiRequestMetadata,
  AiTaskRequestContextDeps,
  BuildAiRequestLogStateResult,
  PromptDigestMeta,
} from './aiRequestFlowTypes';

export const buildShortTermEntries = (
  repository: InterviewCardRepository,
  cardId: string | undefined,
  shortTermN: number
): ShortTermEntry[] => {
  if (shortTermN <= 0) {
    return [];
  }
  if (!cardId) {
    const recent = repository.getAll().slice(-shortTermN);
    return collectShortTermEntries(recent);
  }
  const current = repository.getById(cardId);
  const recentCards = current
    ? repository.getBefore(cardId, shortTermN)
    : repository.getAll().slice(-shortTermN);
  return collectShortTermEntries(recentCards);
};

export const collectShortTermEntries = (
  cards: InterviewCardSnapshot[]
): ShortTermEntry[] => {
  const entries: ShortTermEntry[] = [];
  for (const card of cards) {
    const entry = buildShortTermEntry(card);
    if (entry) {
      entries.push(entry);
    }
  }
  return entries;
};

const buildShortTermEntry = (
  card: InterviewCardSnapshot
): ShortTermEntry | null => {
  const question = card.questionText.trim();
  const answer = card.summary?.trim() ?? '';
  if (question.length === 0 && answer.length === 0) {
    return null;
  }
  return { question, answer };
};

const buildRequestMetadata = (
  deps: Pick<AiTaskRequestContextDeps, 'requestId' | 'cardId'>,
  memoryConfig: MemoryConfig,
  shortTermCount: number,
  knowledgeBaseIds: string[]
): AiRequestMetadata => ({
  requestId: deps.requestId,
  cardId: deps.cardId,
  shortTermEnabled: memoryConfig.shortTermEnabled,
  longTermEnabled: memoryConfig.longTermEnabled,
  shortTermCount,
  longTermTopK: memoryConfig.longTermTopK,
  knowledgeBaseCount: knowledgeBaseIds.length,
});

const buildPromptDigestMeta = (input: {
  requestId: number;
  cardId?: string;
  promptLength: number;
  shortTermBlockCount: number;
  longTermBlockCount: number;
  knowledgeBaseCount: number;
}): PromptDigestMeta => ({
  requestId: input.requestId,
  cardId: input.cardId,
  promptLength: input.promptLength,
  shortTermBlockCount: input.shortTermBlockCount,
  longTermBlockCount: input.longTermBlockCount,
  knowledgeBaseCount: input.knowledgeBaseCount,
});

export const buildAiRequestLogState = (input: {
  deps: Pick<AiTaskRequestContextDeps, 'requestId' | 'cardId'>;
  memoryConfig: MemoryConfig;
  shortTermCount: number;
  timeoutMs: number;
}): BuildAiRequestLogStateResult => {
  const knowledgeBaseIds = input.memoryConfig.knowledgeBaseIds ?? [];
  const requestMetadata = buildRequestMetadata(
    input.deps,
    input.memoryConfig,
    input.shortTermCount,
    knowledgeBaseIds
  );
  const requestLogBase = {
    ...requestMetadata,
    timeoutMs: input.timeoutMs,
  };
  return {
    requestMetadata,
    requestLogBase,
    buildPromptDigestMeta: (params: {
      promptLength: number;
      longTermBlockCount: number;
    }): PromptDigestMeta =>
      buildPromptDigestMeta({
        requestId: requestMetadata.requestId,
        cardId: requestMetadata.cardId,
        promptLength: params.promptLength,
        shortTermBlockCount: requestMetadata.shortTermCount,
        longTermBlockCount: params.longTermBlockCount,
        knowledgeBaseCount: knowledgeBaseIds.length,
      }),
  };
};
