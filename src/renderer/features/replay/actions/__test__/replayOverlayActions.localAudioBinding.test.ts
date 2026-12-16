import { describe, expect, it, vi } from 'vitest';
import { handleReplayOverlayAction } from '../replayOverlayActions';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';

vi.mock('renderer/application/runtime/factories/runtimeHelpers', () => ({
  getWindowLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

const createViewState = (): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards: [
    {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释 useMemo',
      answerText: '',
      createdAt: 1,
    },
  ],
  cardsStatus: 'ready',
  cardsTotalCount: 1,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

const createSegment = () => ({
  segmentId: 'local-segment-1',
  durationSec: 12,
  effectiveSpeechSec: 8,
  storageRef: 'audio://local-segment-1',
  capturedAt: 100,
  captureConfig: {
    vadEngine: 'silero',
    vadCompactEnabled: true,
    trackProfile: 'sentence_window_commit',
  },
});

describe('handleReplayOverlayAction local audio binding', () => {
  it('binds local audio through replay service without triggering STT or AI', async () => {
    const replayService = {
      bindLocalAudioSegment: vi.fn().mockResolvedValue({
        kind: 'bound',
        cardId: 'card-1',
        slot: 'candidateAnswerSource',
        semanticRole: 'candidate_answer_source',
      }),
    };
    const interviewAnswerApplicationService = { execute: vi.fn() };
    const sttCoordinator = { commitWindowNow: vi.fn() };

    await handleReplayOverlayAction({
      action: {
        type: 'BIND_LOCAL_AUDIO_SEGMENT',
        segment: createSegment(),
      },
      viewState: createViewState(),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      captureDraft: undefined,
      interviewMode: 'interviewee',
      interviewAnswerApplicationService: interviewAnswerApplicationService as never,
      sttCoordinator,
    });

    expect(replayService.bindLocalAudioSegment).toHaveBeenCalledWith({
      sessionId: 'session-1',
      activeCardId: 'card-1',
      mode: 'interviewee',
      segment: createSegment(),
    });
    expect(interviewAnswerApplicationService.execute).not.toHaveBeenCalled();
    expect(sttCoordinator.commitWindowNow).not.toHaveBeenCalled();
  });

  it('does not bind local audio without a selected session', async () => {
    const replayService = {
      bindLocalAudioSegment: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: {
        type: 'BIND_LOCAL_AUDIO_SEGMENT',
        segment: createSegment(),
      },
      viewState: {
        ...createViewState(),
        selectedSessionId: null,
      },
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      captureDraft: undefined,
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
    });

    expect(replayService.bindLocalAudioSegment).not.toHaveBeenCalled();
  });

  it('rebinds a persisted unbound segment to the selected card', async () => {
    const replayService = {
      rebindUnboundAudioSegment: vi.fn().mockResolvedValue({ kind: 'bound' }),
    };

    await handleReplayOverlayAction({
      action: {
        type: 'REBIND_UNBOUND_AUDIO_SEGMENT',
        segmentId: 'local-segment-1',
        cardId: 'card-1',
      },
      viewState: createViewState(),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      captureDraft: undefined,
      interviewMode: 'interviewee',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
    });

    expect(replayService.rebindUnboundAudioSegment).toHaveBeenCalledWith({
      sessionId: 'session-1',
      cardId: 'card-1',
      segmentId: 'local-segment-1',
    });
  });
});
