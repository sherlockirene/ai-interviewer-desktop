// E04 专属产品快照：三道连续追问、双音频证据与实时提示内容。
// 该文件只为 E04 Story 提供确定性数据，不依赖其他集的 Story 入口或状态机。
import type {
  CardViewModel,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { AiAnswerState } from 'renderer/domain/ai/contracts';
import {
  type JourneyState,
  buildJourneyVideoState,
  buildJourneyViewState,
} from '../journey-v1/state';
import { CAPTURED_AT } from './liveInterviewData';
import {
  LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS,
  LIVE_INTERVIEW_GUIDANCE_QUESTIONS,
  LIVE_INTERVIEW_GUIDANCE_QUESTION_CHAIN,
  type LiveInterviewGuidanceQuestionId,
  answerAt,
  answerFieldStatusAt,
  audioBindingsFor,
  cardIdFor,
} from './liveInterviewGuidanceContent';
import {
  LIVE_INTERVIEW_GUIDANCE_JOURNEY_PHASE,
  LIVE_INTERVIEW_GUIDANCE_QUESTION,
  type LiveInterviewGuidanceStage,
} from './liveInterviewGuidanceStages';

const QUESTION_CHAIN = LIVE_INTERVIEW_GUIDANCE_QUESTION_CHAIN;

const answerReadyAt = (stage: LiveInterviewGuidanceStage): boolean =>
  stage.endsWith('-active') ||
  stage.startsWith('dock-') ||
  stage === 'preflight-devices' ||
  stage === 'replay-evidence';

const activeCardIdAt = (
  stage: LiveInterviewGuidanceStage,
  questionId: LiveInterviewGuidanceQuestionId
): string => {
  if (stage === 'q2-editor-close') return cardIdFor('q1');
  if (stage === 'q3-editor-close' || stage === 'dock-select-q2') {
    return cardIdFor('q2');
  }
  return cardIdFor(questionId);
};

const activeQuestionIdAt = (
  stage: LiveInterviewGuidanceStage,
  questionId: LiveInterviewGuidanceQuestionId
): LiveInterviewGuidanceQuestionId => {
  if (stage === 'q2-editor-close') return 'q1';
  if (stage === 'q3-editor-close' || stage === 'dock-select-q2') {
    return 'q2';
  }
  return questionId;
};

const answerFractionAt = (
  stage: LiveInterviewGuidanceStage,
  fraction: number
): number =>
  stage.endsWith('-active') ? Math.max(0, Math.min(0.96, fraction)) : 1;

const buildCard = (
  questionId: LiveInterviewGuidanceQuestionId,
  activeCardId: string,
  answerReady: boolean,
  answerFraction: number
): CardViewModel => ({
  cardId: cardIdFor(questionId),
  questionText: LIVE_INTERVIEW_GUIDANCE_QUESTIONS[questionId],
  ...(answerReady
    ? {
        answer: answerAt(questionId, answerFraction),
        answerStatus:
          answerFraction < 1 ? ('partial' as const) : ('done' as const),
        candidateAnswerText:
          LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS[questionId],
      }
    : {}),
  audioBindings: {
    questionSource: audioBindingsFor(questionId).questionSource,
    candidateAnswerSource: answerReady
      ? audioBindingsFor(questionId).candidateAnswerSource
      : [],
  },
  isActive: cardIdFor(questionId) === activeCardId,
});

const buildAiState = (
  stage: LiveInterviewGuidanceStage,
  questionId: LiveInterviewGuidanceQuestionId,
  activeCardId: string,
  answerFraction: number
): AiAnswerState => {
  const question = LIVE_INTERVIEW_GUIDANCE_QUESTIONS[questionId];
  const answer = answerAt(questionId, answerFraction);
  if (!answerReadyAt(stage)) return { status: 'idle' };
  if (stage.endsWith('-active') && answerFraction < 1) {
    const fieldStatus = answerFieldStatusAt(answerFraction);
    const partialAnswer = {
      summary: answer.summary,
      keyPoints: answer.keyPoints,
      explanation: answer.explanation,
      ...(answer.reasoning === undefined
        ? {}
        : { reasoning: answer.reasoning }),
    };
    return {
      status: 'streaming',
      generation: 1,
      question,
      cardId: activeCardId,
      partialAnswer: {
        ...partialAnswer,
        fieldStatus,
      },
      stream: {
        phase: 'streaming',
        partialAnswer: {
          ...partialAnswer,
          fieldStatus,
        },
        deltaCount: Math.max(1, Math.round(answer.explanation.length / 8)),
        firstDeltaAt: 420,
        lastDeltaAt: 420 + answer.explanation.length * 4,
      },
    };
  }
  return {
    status: 'completed',
    generation: 1,
    question,
    cardId: activeCardId,
    answer: {
      summary: answer.summary,
      keyPoints: answer.keyPoints,
      explanation: answer.explanation,
      ...(answer.reasoning === undefined
        ? {}
        : { reasoning: answer.reasoning }),
    },
    performance: {
      totalDurationMs: 4600,
      firstTokenLatencyMs: 420,
      streamDeltaCount: 72,
      streamFallbackOccurred: false,
    },
  };
};

export const buildLiveInterviewGuidanceState = (
  stage: LiveInterviewGuidanceStage,
  overrides: Partial<JourneyState> = {}
): JourneyState => {
  const questionId = LIVE_INTERVIEW_GUIDANCE_QUESTION[stage];
  const activeCardId = activeCardIdAt(stage, questionId);
  const isPreflight = stage === 'preflight-devices';
  return buildJourneyVideoState(LIVE_INTERVIEW_GUIDANCE_JOURNEY_PHASE[stage], {
    activeCardId,
    // 独立 Story 默认展示正式投影的第一帧；两次点击后的变化由 overrides 表达。
    remoteDeviceId: isPreflight ? 'macbook-mic' : 'blackhole-2ch',
    localEnabled: !isPreflight,
    localDeviceId: isPreflight ? null : 'airpods-pro',
    quickControlsCollapsed: stage !== 'preflight-devices',
    remoteSelectOpen: isPreflight,
    localPanelOpen: false,
    localSelectOpen: false,
    ...overrides,
  });
};

export type LiveInterviewGuidanceViewOptions = Readonly<{
  transcriptFraction?: number;
  answerFraction?: number;
  stateOverrides?: Partial<JourneyState>;
}>;

export const buildLiveInterviewGuidanceViewState = (
  stage: LiveInterviewGuidanceStage,
  options: LiveInterviewGuidanceViewOptions = {}
): InterviewViewState => {
  const questionId = LIVE_INTERVIEW_GUIDANCE_QUESTION[stage];
  const activeIndex = QUESTION_CHAIN.indexOf(questionId);
  const transcriptFraction = Math.max(
    0,
    Math.min(1, options.transcriptFraction ?? 1)
  );
  const answerFraction = Math.max(0, Math.min(1, options.answerFraction ?? 1));
  const state = buildLiveInterviewGuidanceState(stage, options.stateOverrides);
  const activeCardId = state.activeCardId ?? cardIdFor(questionId);
  const activeQuestionId = activeQuestionIdAt(stage, questionId);
  const base = buildJourneyViewState(state);
  const visibleIds =
    stage === 'replay-evidence'
      ? QUESTION_CHAIN
      : QUESTION_CHAIN.slice(
          0,
          activeIndex + (stage.endsWith('editor-close') ? 0 : 1)
        );
  const cards = visibleIds.map((id, index) =>
    buildCard(
      id,
      activeCardId,
      index < activeIndex || answerReadyAt(stage),
      id === questionId ? answerFractionAt(stage, answerFraction) : 1
    )
  );
  const question = LIVE_INTERVIEW_GUIDANCE_QUESTIONS[questionId];
  const isListening = stage.endsWith('editor-close');
  const transcriptComplete = isListening && transcriptFraction >= 1;
  const currentAnswerFraction = answerFractionAt(stage, answerFraction);

  return {
    ...base,
    status: isListening
      ? 'capturing'
      : stage.endsWith('streaming')
        ? 'awaiting_ai'
        : 'generated',
    stt: isListening
      ? {
          status: 'listening',
          ...(transcriptComplete
            ? { finalText: question }
            : {
                partialText: question.slice(
                  0,
                  Math.max(1, Math.round(question.length * transcriptFraction))
                ),
              }),
        }
      : { status: 'idle' },
    ai: buildAiState(
      stage,
      activeQuestionId,
      activeCardId,
      currentAnswerFraction
    ),
    ...(transcriptComplete
      ? {
          pendingQuestion: {
            text: question,
            source: 'stt' as const,
            timestamp: CAPTURED_AT,
          },
        }
      : {}),
    cards: {
      all: cards,
      activeCardId,
      totalCount: cards.length,
      hasMore: stage !== 'replay-evidence',
    },
  };
};
