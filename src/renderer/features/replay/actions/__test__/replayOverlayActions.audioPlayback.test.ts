import { describe, expect, it, vi } from 'vitest';

import type {
  AudioBindingSegment,
  UnboundAudioSegment,
} from 'renderer/application/domain/replay/audioBindings';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import { handleReplayOverlayAction } from '../replayOverlayActions';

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
  cards: [],
  cardsStatus: 'ready',
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

const createSegment = (): AudioBindingSegment => ({
  segmentId: 'question-audio-1',
  audioParty: 'local',
  semanticRole: 'question_source',
  durationSec: 5,
  effectiveSpeechSec: 2,
  storageRef: '/tmp/question.wav',
  capturedAt: 10,
  boundAt: 20,
  captureConfig: { mode: 'device' },
});

const createUnboundSegment = (): UnboundAudioSegment => ({
  segmentId: 'unbound-audio-1',
  audioParty: 'remote',
  semanticRole: 'candidate_answer_source',
  reason: 'missing_active_card',
  durationSec: 7,
  effectiveSpeechSec: 3,
  storageRef: '/tmp/unbound.wav',
  capturedAt: 10,
  unboundAt: 20,
  captureConfig: { mode: 'device' },
});

describe('handleReplayOverlayAction audio playback', () => {
  it('routes one bound segment transcription without exposing its file path in the action', async () => {
    const replayService = {
      transcribeBoundAudioSegment: vi.fn().mockResolvedValue(undefined),
    };

    await handleReplayOverlayAction({
      action: {
        type: 'TRANSCRIBE_BOUND_AUDIO_SEGMENT',
        cardId: 'card-1',
        slot: 'questionSource',
        segmentId: 'question-audio-1',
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

    expect(replayService.transcribeBoundAudioSegment).toHaveBeenCalledWith({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'questionSource',
      segmentId: 'question-audio-1',
    });
  });

  it('routes an explicit retranscription through the dedicated replay service entry', async () => {
    const replayService = {
      retranscribeBoundAudioSegment: vi.fn().mockResolvedValue(undefined),
    };

    await handleReplayOverlayAction({
      action: {
        type: 'RETRANSCRIBE_BOUND_AUDIO_SEGMENT',
        cardId: 'card-1',
        slot: 'questionSource',
        segmentId: 'question-audio-1',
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

    expect(replayService.retranscribeBoundAudioSegment).toHaveBeenCalledWith({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'questionSource',
      segmentId: 'question-audio-1',
    });
  });

  it('routes group transcription and true cancellation to replay service', async () => {
    const replayService = {
      transcribePendingBoundAudioInSlot: vi.fn().mockResolvedValue(undefined),
      cancelBoundAudioTranscription: vi.fn(),
    };
    const base = {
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
      interviewMode: 'interviewee' as const,
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
    };

    await handleReplayOverlayAction({
      ...base,
      action: {
        type: 'TRANSCRIBE_PENDING_BOUND_AUDIO_SLOT',
        cardId: 'card-1',
        slot: 'candidateAnswerSource',
      },
    });
    await handleReplayOverlayAction({
      ...base,
      action: { type: 'CANCEL_BOUND_AUDIO_TRANSCRIPTION' },
    });

    expect(
      replayService.transcribePendingBoundAudioInSlot
    ).toHaveBeenCalledWith({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
    });
    expect(replayService.cancelBoundAudioTranscription).toHaveBeenCalledOnce();
  });

  it('routes audio binding playback to the injected playback port', async () => {
    const playAudioBinding = vi.fn().mockResolvedValue(undefined);
    const segment = createSegment();

    await handleReplayOverlayAction({
      action: {
        type: 'PLAY_AUDIO_BINDING',
        segment,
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
      replayService: {} as never,
      pendingQuestion: undefined,
      captureDraft: undefined,
      interviewMode: 'interviewee',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
      playAudioBinding,
    });

    expect(playAudioBinding).toHaveBeenCalledWith(segment);
  });

  it('sets retryable error state when audio playback fails', async () => {
    const playAudioBinding = vi
      .fn()
      .mockRejectedValue(new Error('playback failed'));
    const setErrorStatus = vi.fn();
    const segment = createSegment();

    await handleReplayOverlayAction({
      action: {
        type: 'PLAY_AUDIO_BINDING',
        segment,
      },
      viewState: createViewState(),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus,
      setErrorStatusForCard: vi.fn(),
      replayService: {} as never,
      pendingQuestion: undefined,
      captureDraft: undefined,
      interviewMode: 'interviewee',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
      playAudioBinding,
    });

    expect(setErrorStatus).toHaveBeenCalledWith('retryable_error');
  });

  it('confirms and deletes the bound audio segment with its file', async () => {
    const segment = createSegment();
    const replayService = {
      deleteAudioBindingSegment: vi.fn().mockResolvedValue(undefined),
    };
    const deleteAudioBindingFile = vi.fn().mockResolvedValue(undefined);

    await handleReplayOverlayAction({
      action: {
        type: 'DELETE_AUDIO_BINDING',
        cardId: 'card-1',
        slot: 'questionSource',
        segment,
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
      confirmAudioBindingDelete: vi.fn(() => true),
      deleteAudioBindingFile,
    });

    expect(replayService.deleteAudioBindingSegment).toHaveBeenCalledWith({
      sessionId: 'session-1',
      cardId: 'card-1',
      slot: 'questionSource',
      segmentId: segment.segmentId,
    });
    expect(deleteAudioBindingFile).toHaveBeenCalledWith(segment);
  });

  it('删除 AI 朗读证据时同步删除对应持久语音资产', async () => {
    const segment = { ...createSegment(), captureConfig: { source: 'generated_tts' } };
    const deleteGeneratedSpeech = vi.fn().mockResolvedValue(undefined);
    await handleReplayOverlayAction({ action: { type: 'DELETE_AUDIO_BINDING', cardId: 'card-1', slot: 'questionSource', segment }, viewState: createViewState(), activeCardId: 'card-1', setActiveCardId: vi.fn(), setPendingQuestion: vi.fn(), setCaptureDraft: vi.fn(), clearSttAppendContext: vi.fn(), resetTaskStateForCard: vi.fn(), setErrorStatus: vi.fn(), setErrorStatusForCard: vi.fn(), replayService: { deleteAudioBindingSegment: vi.fn() } as never, pendingQuestion: undefined, captureDraft: undefined, interviewMode: 'interviewee', interviewAnswerApplicationService: { execute: vi.fn() } as never, confirmAudioBindingDelete: () => true, deleteAudioBindingFile: vi.fn(), deleteGeneratedSpeech });
    expect(deleteGeneratedSpeech).toHaveBeenCalledWith('card-1', segment.segmentId);
  });
  it('AI 语音资产删除失败时保留证据绑定以便重试', async () => {
    const segment = { ...createSegment(), captureConfig: { source: 'generated_tts' } };
    const replayService = { deleteAudioBindingSegment: vi.fn() };
    const deleteAudioBindingFile = vi.fn();
    await handleReplayOverlayAction({ action: { type: 'DELETE_AUDIO_BINDING', cardId: 'card-1', slot: 'questionSource', segment }, viewState: createViewState(), activeCardId: 'card-1', setActiveCardId: vi.fn(), setPendingQuestion: vi.fn(), setCaptureDraft: vi.fn(), clearSttAppendContext: vi.fn(), resetTaskStateForCard: vi.fn(), setErrorStatus: vi.fn(), setErrorStatusForCard: vi.fn(), replayService: replayService as never, pendingQuestion: undefined, captureDraft: undefined, interviewMode: 'interviewee', interviewAnswerApplicationService: { execute: vi.fn() } as never, confirmAudioBindingDelete: () => true, deleteAudioBindingFile, deleteGeneratedSpeech: vi.fn().mockRejectedValue(new Error('failed')) });
    expect(replayService.deleteAudioBindingSegment).not.toHaveBeenCalled();
    expect(deleteAudioBindingFile).not.toHaveBeenCalled();
  });

  it('skips audio deletion when the user cancels confirmation', async () => {
    const segment = createSegment();
    const replayService = {
      deleteAudioBindingSegment: vi.fn(),
    };
    const deleteAudioBindingFile = vi.fn();

    await handleReplayOverlayAction({
      action: {
        type: 'DELETE_AUDIO_BINDING',
        cardId: 'card-1',
        slot: 'questionSource',
        segment,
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
      confirmAudioBindingDelete: vi.fn(() => false),
      deleteAudioBindingFile,
    });

    expect(replayService.deleteAudioBindingSegment).not.toHaveBeenCalled();
    expect(deleteAudioBindingFile).not.toHaveBeenCalled();
  });

  it('confirms and deletes an unbound audio segment with its file', async () => {
    const segment = createUnboundSegment();
    const replayService = {
      deleteUnboundAudioSegment: vi.fn().mockResolvedValue(undefined),
    };
    const deleteAudioBindingFile = vi.fn().mockResolvedValue(undefined);

    await handleReplayOverlayAction({
      action: { type: 'DELETE_UNBOUND_AUDIO_SEGMENT', segment },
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
      confirmAudioBindingDelete: vi.fn(() => true),
      deleteAudioBindingFile,
    });

    expect(replayService.deleteUnboundAudioSegment).toHaveBeenCalledWith({
      sessionId: 'session-1',
      segmentId: segment.segmentId,
    });
    expect(deleteAudioBindingFile).toHaveBeenCalledWith(segment);
  });
});
