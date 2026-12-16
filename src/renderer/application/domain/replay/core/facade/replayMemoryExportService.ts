// replayMemoryExportService handles replay session memory export behavior.
import type { Logger } from 'lib/logger/Logger';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import type { MemoryWriteService } from 'renderer/application/domain/memory/MemoryWriteService';
import { INTERVIEW_KNOWLEDGE_BASE_ID } from 'lib/memory/knowledgeBase';

export const exportReplaySessionToMemory = async (input: {
  viewState: InterviewReplayViewState;
  logger: Logger;
  memoryWriteService?: MemoryWriteService;
}): Promise<void> => {
  if (!input.memoryWriteService) {
    input.logger.info('memory.export.skipped', {
      reason: 'writer_unavailable',
    });
    return;
  }
  const { selectedSessionId, cards } = input.viewState;
  if (!selectedSessionId || cards.length === 0) {
    input.logger.info('memory.export.skipped', {
      reason: !selectedSessionId ? 'no_session' : 'no_cards',
      cardCount: cards.length,
    });
    return;
  }
  try {
    await input.memoryWriteService.writeInterviewSession({
      sessionId: selectedSessionId,
      knowledgeBaseId: INTERVIEW_KNOWLEDGE_BASE_ID,
      cards,
    });
    input.logger.info('memory.export.complete', {
      sessionId: selectedSessionId,
      cardCount: cards.length,
    });
  } catch (_error) {
    input.logger.debug('memory.write.degraded', {
      module: 'memory',
      operation: 'session_export',
      degraded: true,
    });
  }
};
