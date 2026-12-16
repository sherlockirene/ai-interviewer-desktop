import { describe, expect, it, vi } from 'vitest';

import { macosSpeechRewriteSession } from 'renderer/facade/__test__/fixtures/macosSpeechRewriteSession';
import { createMacosTranscriptProjection } from 'preload/ai/request/stt/macosTranscriptProjection';
import { SttSessionController } from '../controllers/SttSessionController';
import { InterviewPendingQuestionManager } from '../domain/coordinator/handlers/interviewPendingQuestion';

describe('macOS STT pipeline replay', () => {
  it('replaces rewrites and commits the unique final without historical duplication', () => {
    const projection = createMacosTranscriptProjection();
    const controller = new SttSessionController();
    const pending = new InterviewPendingQuestionManager({
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      notify: vi.fn(),
      createCardId: () => 'card-1',
    });
    controller.startListening();

    for (const event of macosSpeechRewriteSession) {
      const result = projection.apply(event);
      if (result.decision === 'replace_partial') {
        controller.setPartialText(result.provisionalText, { replace: true });
      }
      if (result.decision === 'commit_final') {
        controller.setFinalText(result.finalText);
        pending.appendFromStt(result.finalText, {
          sessionId: event.sessionId,
          segmentId: event.segmentId,
          revision: event.revision,
        });
      }
    }

    expect(controller.getState().partialText).toBeUndefined();
    expect(controller.getState().finalText).toBe('每层时间关联信息');
    expect(pending.getPendingQuestion()?.text).toBe('每层时间关联信息');
  });
});
