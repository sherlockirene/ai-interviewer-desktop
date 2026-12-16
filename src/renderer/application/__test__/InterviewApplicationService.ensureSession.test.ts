// Unit tests for InterviewApplicationService ensureSession callback.
// Tests that handleAiRequest calls ensureSession when no session is active.
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { InterviewApplicationService } from '../domain/interview/InterviewApplicationService';
import { AiSessionController } from '../controllers/AiSessionController';
import { setCurrentSessionId } from '../domain/billing/sttBillingStorage';

const sampleAnswer = {
  summary: 'Test answer.',
  keyPoints: ['Point 1'],
  explanation: 'Test explanation.',
};

const createMockLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

const createSttFacade = () => ({
  startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
  stopListening: vi.fn().mockResolvedValue(undefined),
  updateConfig: vi.fn().mockResolvedValue(undefined),
});

describe('InterviewApplicationService (ensureSession)', () => {
  beforeEach(() => {
    setCurrentSessionId(null);
  });

  afterEach(() => {
    setCurrentSessionId(null);
  });

  it('does not call ensureSession when a session is already active', async () => {
    const ensureSession = vi.fn().mockResolvedValue('test-session');
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockResolvedValue({
        rawText: JSON.stringify(sampleAnswer),
      }),
    };
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade,
      aiController: new AiSessionController(),
      options: { logger: createMockLogger(), ensureSession },
    });

    // Simulate an active session (replay mode)
    setCurrentSessionId('existing-session');

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'test question',
    });

    expect(ensureSession).not.toHaveBeenCalled();
  });
});
