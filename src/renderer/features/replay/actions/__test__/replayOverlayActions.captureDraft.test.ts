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

const createDraft = () => ({
  id: 'draft-1',
  kind: 'candidate_answer' as const,
  text: '我会缓存昂贵计算结果',
  source: 'stt' as const,
  audioParty: 'remote' as const,
  semanticRole: 'candidate_answer_source' as const,
  createdAt: 1,
  updatedAt: 1,
});

describe('handleReplayOverlayAction capture draft', () => {
  it('句窗识别失败后保留已封存证据，重试成功才绑定原片段', async () => {
    const replayService = { updateCandidateAnswer: vi.fn(), generateInterviewerAssessment: vi.fn(), bindSubmittedAudioEvidence: vi.fn() };
    const segment = { segmentId: 'local-audio-1', durationSec: 3, effectiveSpeechSec: 2, storageRef: '/audio/1.wav', capturedAt: 1, captureConfig: { mode: 'device', deviceId: 'device' } };
    const sttCoordinator = { commitWindowNow: vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce('识别结果'), finalizeReplayAudioSegments: vi.fn().mockResolvedValue({ local: segment, remote: null }) };
    const onResetTranscript = vi.fn();
    const request = {
      action: { type: 'SUBMIT_CAPTURE_DRAFT', draft: createDraft() }, viewState: createViewState(),
      activeCardId: 'card-1', setActiveCardId: vi.fn(), setPendingQuestion: vi.fn(), setCaptureDraft: vi.fn(),
      clearSttAppendContext: vi.fn(), resetTaskStateForCard: vi.fn(), setErrorStatus: vi.fn(), setErrorStatusForCard: vi.fn(),
      replayService: replayService as never, pendingQuestion: undefined, captureDraft: createDraft(), interviewMode: 'interviewer',
      interviewAnswerApplicationService: { execute: vi.fn() } as never, getSttSessionMode: () => 'sentence_window_commit',
      sttController: { getState: () => ({ status: 'listening', windowBufferedSec: 3 }), setCommitFailed: vi.fn() } as never,
      sttCoordinator: sttCoordinator as never, onResetTranscript,
    } as Parameters<typeof handleReplayOverlayAction>[0];
    await handleReplayOverlayAction(request);
    expect(replayService.updateCandidateAnswer).not.toHaveBeenCalled();
    expect(replayService.generateInterviewerAssessment).not.toHaveBeenCalled();
    expect(sttCoordinator.finalizeReplayAudioSegments).toHaveBeenCalledTimes(1);
    expect(onResetTranscript).not.toHaveBeenCalled();
    await handleReplayOverlayAction(request);
    expect(sttCoordinator.finalizeReplayAudioSegments).toHaveBeenCalledTimes(1);
    expect(replayService.bindSubmittedAudioEvidence).toHaveBeenCalledWith(expect.objectContaining({ segments: { local: segment, remote: null } }));
  });
  it('saves interviewer candidate answer without calling QA generation', async () => {
    const replayService = {
      updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
      generateInterviewerAssessment: vi.fn().mockResolvedValue(undefined),
      createCard: vi.fn(),
      getViewState: vi.fn(),
    };
    const interviewAnswerApplicationService = {
      execute: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: { type: 'SUBMIT_CAPTURE_DRAFT', draft: createDraft() },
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
      captureDraft: createDraft(),
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: interviewAnswerApplicationService as never,
    });

    expect(replayService.updateCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      '我会缓存昂贵计算结果',
      'capture_draft'
    );
    expect(interviewAnswerApplicationService.execute).not.toHaveBeenCalled();
    expect(replayService.createCard).not.toHaveBeenCalled();
  });

  it('generates interviewer assessment after candidate answer is saved', async () => {
    const calls: string[] = [];
    const replayService = {
      updateCandidateAnswer: vi.fn().mockImplementation(async () => {
        calls.push('save-answer');
      }),
      generateInterviewerAssessment: vi.fn().mockImplementation(async () => {
        calls.push('generate-assessment');
      }),
      createCard: vi.fn(),
      getViewState: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: { type: 'SUBMIT_CAPTURE_DRAFT', draft: createDraft() },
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
      captureDraft: createDraft(),
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
    });

    expect(replayService.generateInterviewerAssessment).toHaveBeenCalledWith(
      'session-1',
      'card-1'
    );
    expect(calls).toEqual(['save-answer', 'generate-assessment']);
  });

  it('commits buffered remote STT text before saving an interviewer answer draft', async () => {
    const replayService = {
      updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
      generateInterviewerAssessment: vi.fn().mockResolvedValue(undefined),
      getViewState: vi.fn(),
    };
    const sttCoordinator = {
      commitWindowNow: vi
        .fn()
        .mockResolvedValue('候选人回答：useMemo 缓存计算结果'),
    };
    const setCaptureDraft = vi.fn();

    await handleReplayOverlayAction({
      action: { type: 'SUBMIT_CAPTURE_DRAFT' },
      viewState: createViewState(),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft,
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      captureDraft: undefined,
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
      getSttSessionMode: () => 'sentence_window_commit',
      sttController: {
        getState: () => ({ status: 'listening', windowBufferedSec: 4 }),
        setCommitInFlight: vi.fn().mockReturnValue(true),
        setCommitFailed: vi.fn().mockReturnValue(true),
        markWindowCommitCompleted: vi.fn().mockReturnValue(true),
      },
      sttCoordinator,
      incrementAttemptOrPending: vi.fn(),
      incrementSuccessOrPending: vi.fn(),
      onResetTranscript: vi.fn(),
    });

    expect(sttCoordinator.commitWindowNow).toHaveBeenCalledTimes(1);
    expect(replayService.updateCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      '候选人回答：useMemo 缓存计算结果',
      'capture_draft'
    );
    expect(replayService.generateInterviewerAssessment).toHaveBeenCalledWith(
      'session-1',
      'card-1'
    );
    expect(setCaptureDraft).toHaveBeenCalledWith(undefined);
  });

  it('finalizes and binds both interviewer audio parties to the submitted card', async () => {
    const localSegment = {
      segmentId: 'local-audio-1',
      durationSec: 3,
      effectiveSpeechSec: 2,
      storageRef: '/recordings/local-audio-1.wav',
      capturedAt: 1_000,
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    };
    const replayService = {
      updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
      generateInterviewerAssessment: vi.fn().mockResolvedValue(undefined),
      bindSubmittedAudioEvidence: vi.fn().mockResolvedValue(undefined),
      getViewState: vi.fn(),
    };
    const sttCoordinator = {
      commitWindowNow: vi.fn(),
      finalizeReplayAudioSegments: vi.fn().mockResolvedValue({
        local: localSegment,
        remote: {
          ...localSegment,
          segmentId: 'remote-audio-1',
          audioParty: 'remote',
          storageRef: '/recordings/remote-audio-1.wav',
        },
      }),
    };

    await handleReplayOverlayAction({
      action: { type: 'SUBMIT_CAPTURE_DRAFT', draft: createDraft() },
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
      captureDraft: createDraft(),
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
      sttCoordinator: sttCoordinator as never,
    });

    expect(sttCoordinator.finalizeReplayAudioSegments).toHaveBeenCalledTimes(1);
    expect(replayService.bindSubmittedAudioEvidence).toHaveBeenCalledWith({
      snapshot: {
        sessionId: 'session-1',
        mode: 'interviewer',
        oldActiveCardId: 'card-1',
      },
      destination: { currentCardId: 'card-1' },
      segments: {
        local: localSegment,
        remote: expect.objectContaining({
          segmentId: 'remote-audio-1',
          audioParty: 'remote',
        }),
      },
    });
  });

  it('submits a draft to the current card after the user switches cards', async () => {
    const localSegment = {
      segmentId: 'local-audio-1',
      durationSec: 3,
      effectiveSpeechSec: 2,
      storageRef: '/recordings/local-audio-1.wav',
      capturedAt: 1_000,
      captureConfig: { mode: 'device', deviceId: 'local-device' },
    };
    const replayService = {
      updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
      generateInterviewerAssessment: vi.fn().mockResolvedValue(undefined),
      bindSubmittedAudioEvidence: vi.fn().mockResolvedValue(undefined),
      getViewState: vi.fn(),
    };
    const setCaptureDraft = vi.fn();
    const draft = createDraft();
    const sttCoordinator = {
      finalizeLocalAudioSegment: vi.fn().mockResolvedValue(localSegment),
    };

    await handleReplayOverlayAction({
      action: { type: 'SUBMIT_CAPTURE_DRAFT', draft },
      viewState: createViewState(),
      activeCardId: 'card-2',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft,
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      captureDraft: draft,
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
      sttCoordinator: sttCoordinator as never,
    });

    expect(sttCoordinator.finalizeLocalAudioSegment).toHaveBeenCalledTimes(1);
    expect(replayService.updateCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-2',
      '我会缓存昂贵计算结果',
      'capture_draft'
    );
    expect(replayService.generateInterviewerAssessment).toHaveBeenCalledWith(
      'session-1',
      'card-2'
    );
    expect(replayService.bindSubmittedAudioEvidence).toHaveBeenCalledWith({
      snapshot: {
        sessionId: 'session-1',
        mode: 'interviewer',
        oldActiveCardId: 'card-2',
      },
      destination: { currentCardId: 'card-2' },
      segments: { local: localSegment, remote: null },
    });
    expect(setCaptureDraft).toHaveBeenCalledWith(undefined);
  });

  it('keeps interviewer draft when active card is missing', async () => {
    const setCaptureDraft = vi.fn();
    const replayService = {
      updateCandidateAnswer: vi.fn(),
      createCard: vi.fn(),
      getViewState: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: { type: 'SUBMIT_CAPTURE_DRAFT', draft: createDraft() },
      viewState: createViewState(),
      activeCardId: null,
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      setCaptureDraft,
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      replayService: replayService as never,
      pendingQuestion: undefined,
      captureDraft: createDraft(),
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
    });

    expect(replayService.updateCandidateAnswer).not.toHaveBeenCalled();
    expect(setCaptureDraft).not.toHaveBeenCalledWith(undefined);
  });

  it('regenerates next question from the active interviewer card', async () => {
    const replayService = {
      regenerateNextQuestionDraft: vi.fn().mockResolvedValue(undefined),
      getViewState: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: {
        type: 'REGENERATE_NEXT_QUESTION_DRAFT',
        nextQuestionIntent: 'follow_up',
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
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: { execute: vi.fn() } as never,
    });

    expect(replayService.regenerateNextQuestionDraft).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      'follow_up'
    );
  });
});
