// Tests for action-to-handler dispatch in interviewActionHandlers.
import { describe, expect, it, vi } from 'vitest';

import { dispatchUserAction } from '../interviewActionHandlers';

const createContext = () => ({
  handleSttStart: vi.fn().mockResolvedValue(undefined),
  handleSttStop: vi.fn().mockResolvedValue(undefined),
  handleSttCommitWindow: vi.fn().mockResolvedValue(undefined),
  handleSttDebugRefineWindow: vi.fn().mockResolvedValue(undefined),
  handleSttPreviewWindow: vi.fn().mockResolvedValue(undefined),
  handleResetStt: vi.fn().mockResolvedValue(undefined),
  handleClearSttTranscript: vi.fn().mockResolvedValue(undefined),
  handleToggleQuestionFormat: vi.fn(),
  handleSetPendingQuestion: vi.fn(),
  handleAiRequest: vi.fn().mockResolvedValue(undefined),
  handleAiCancel: vi.fn(),
  handleResetAi: vi.fn(),
  handleAcceptPendingQuestion: vi.fn(),
  handleDismissPendingQuestion: vi.fn(),
  handlePreparePendingQuestionSend: vi.fn(),
  handleUndoSttAppend: vi.fn(),
  handleReset: vi.fn().mockResolvedValue(undefined),
  handleCreateCard: vi.fn(),
  handleDeleteCard: vi.fn(),
  handleUpdateCard: vi.fn(),
  handleNavigatePrevCard: vi.fn(),
  handleNavigateNextCard: vi.fn(),
  handleSelectCard: vi.fn(),
});

describe('dispatchUserAction', () => {
  it('routes pending question send preparation to its boundary handler', async () => {
    const context = createContext();

    await dispatchUserAction(context, {
      type: 'PREPARE_PENDING_QUESTION_SEND',
      expectedTimestamp: 101,
    });

    expect(context.handlePreparePendingQuestionSend).toHaveBeenCalledWith(101);
  });

  it('routes STT_WINDOW_COMMIT to handleSttCommitWindow', async () => {
    const context = createContext();

    await dispatchUserAction(context, { type: 'STT_WINDOW_COMMIT' });

    expect(context.handleSttCommitWindow).toHaveBeenCalledTimes(1);
  });

  it('does not throw when commit handler is unavailable', async () => {
    const context = createContext();
    (
      context as {
        handleSttCommitWindow?: () => Promise<void>;
      }
    ).handleSttCommitWindow = undefined;

    await expect(
      dispatchUserAction(context, { type: 'STT_WINDOW_COMMIT' })
    ).resolves.toBeUndefined();
  });

  it('routes STT_WINDOW_PREVIEW to handleSttPreviewWindow', async () => {
    const context = createContext();

    await dispatchUserAction(context, { type: 'STT_WINDOW_PREVIEW' });

    expect(context.handleSttPreviewWindow).toHaveBeenCalledTimes(1);
  });

  it('routes STT_WINDOW_DEBUG_REFINE to handleSttDebugRefineWindow', async () => {
    const context = createContext();

    await dispatchUserAction(context, { type: 'STT_WINDOW_DEBUG_REFINE' });

    expect(context.handleSttDebugRefineWindow).toHaveBeenCalledTimes(1);
  });

  it('passes preview payload to handleSttPreviewWindow', async () => {
    const context = createContext();

    await dispatchUserAction(context, {
      type: 'STT_WINDOW_PREVIEW',
      mode: 'play',
      startSeconds: 4,
    });

    expect(context.handleSttPreviewWindow).toHaveBeenCalledWith({
      mode: 'play',
      startSeconds: 4,
    });
  });

  it('ignores local audio binding in the main runtime dispatcher', async () => {
    const context = createContext();

    await dispatchUserAction(context, {
      type: 'BIND_LOCAL_AUDIO_SEGMENT',
      segment: {
        segmentId: 'local-segment-1',
        durationSec: 12,
        effectiveSpeechSec: 8,
        storageRef: 'audio://local-segment-1',
        capturedAt: 100,
        captureConfig: {
          vadEngine: 'silero',
          vadCompactEnabled: true,
        },
      },
    });

    expect(context.handleAiRequest).not.toHaveBeenCalled();
    expect(context.handleSttCommitWindow).not.toHaveBeenCalled();
    expect(context.handleCreateCard).not.toHaveBeenCalled();
  });

  it('ignores unbound audio recovery in the main runtime dispatcher', async () => {
    const context = createContext();

    await dispatchUserAction(context, {
      type: 'REBIND_UNBOUND_AUDIO_SEGMENT',
      segmentId: 'segment-1',
      cardId: 'card-1',
    });

    expect(context.handleAiRequest).not.toHaveBeenCalled();
    expect(context.handleSttCommitWindow).not.toHaveBeenCalled();
    expect(context.handleCreateCard).not.toHaveBeenCalled();
  });

  it('ignores interviewer next-question regeneration in the main runtime dispatcher', async () => {
    const context = createContext();

    await dispatchUserAction(context, {
      type: 'REGENERATE_NEXT_QUESTION_DRAFT',
      nextQuestionIntent: 'change_topic',
    });

    expect(context.handleAiRequest).not.toHaveBeenCalled();
    expect(context.handleSttCommitWindow).not.toHaveBeenCalled();
    expect(context.handleCreateCard).not.toHaveBeenCalled();
  });
});
