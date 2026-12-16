// E06 使用现有面试舱展示组件，只为本集建立帧驱动的页面快照。
// Q2、回答文本和音频绑定直接来自 E04 的既有 mock，不复制业务内容。
import type {
  CardViewModel,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import {
  buildJourneyVideoState,
  buildJourneyViewState,
} from 'renderer/videoStories/interview/journey-v1/state';
import {
  LIVE_INTERVIEW_GUIDANCE_ANSWERS,
  LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS,
  LIVE_INTERVIEW_GUIDANCE_QUESTIONS,
  answerAt,
  answerFieldStatusAt,
  audioBindingsFor,
  cardIdFor,
} from 'renderer/videoStories/interview/live-interview-guidance-v1/liveInterviewGuidanceContent';
import { BYOK_DEEPSEEK_FLASH } from './byokStoryStages';

export type ByokInterviewViewStage =
  | 'transcribing'
  | 'pending'
  | 'answer-streaming'
  | 'answer-complete'
  | 'usage-proof';

export const BYOK_QUESTION = LIVE_INTERVIEW_GUIDANCE_QUESTIONS.q2;
export const BYOK_CANDIDATE_ANSWER =
  LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS.q2;
export const BYOK_ANSWER_MOCK = LIVE_INTERVIEW_GUIDANCE_ANSWERS.q2;

const CARD_ID = 'e06-byok-q2';
const CAPTURED_AT = 1_794_960_000_000;
export const BYOK_DEEPSEEK_USAGE = { input: 684, output: 126 } as const;

const clamp = (value: number): number => Math.max(0, Math.min(1, value));

// Phrase boundaries and pauses follow the existing E04 Q2 interviewer recording.
const TRANSCRIPT_FIRST_PHRASE_END = BYOK_QUESTION.indexOf('但订单');
const TRANSCRIPT_SECOND_PHRASE_END = BYOK_QUESTION.indexOf('重试时');
const TRANSCRIPT_THIRD_PHRASE_END = BYOK_QUESTION.indexOf('怎样');
const TRANSCRIPT_SPEECH_STOPS = [
  { progress: 0, length: 0 },
  { progress: 0.202, length: TRANSCRIPT_FIRST_PHRASE_END },
  { progress: 0.249, length: TRANSCRIPT_FIRST_PHRASE_END },
  { progress: 0.52, length: TRANSCRIPT_SECOND_PHRASE_END },
  { progress: 0.564, length: TRANSCRIPT_SECOND_PHRASE_END },
  { progress: 0.669, length: TRANSCRIPT_THIRD_PHRASE_END },
  { progress: 0.702, length: TRANSCRIPT_THIRD_PHRASE_END },
  { progress: 1, length: BYOK_QUESTION.length },
] as const;

const partialTranscriptAt = (fraction: number): string => {
  const progress = clamp(fraction);
  for (let index = 1; index < TRANSCRIPT_SPEECH_STOPS.length; index += 1) {
    const previous = TRANSCRIPT_SPEECH_STOPS[index - 1];
    const next = TRANSCRIPT_SPEECH_STOPS[index];
    if (progress > next.progress) continue;
    const span = next.progress - previous.progress;
    const phase = span === 0 ? 1 : (progress - previous.progress) / span;
    const length = Math.round(
      previous.length + (next.length - previous.length) * phase
    );
    return BYOK_QUESTION.slice(0, length);
  }
  return BYOK_QUESTION;
};

const previousQuestionCard = (isActive: boolean): CardViewModel => ({
  cardId: cardIdFor('q1'),
  questionText: LIVE_INTERVIEW_GUIDANCE_QUESTIONS.q1,
  answer: LIVE_INTERVIEW_GUIDANCE_ANSWERS.q1,
  answerStatus: 'done',
  candidateAnswerText: LIVE_INTERVIEW_GUIDANCE_CANDIDATE_ANSWERS.q1,
  audioBindings: audioBindingsFor('q1'),
  isActive,
});

const cardAt = (
  stage: ByokInterviewViewStage,
  answerFraction: number
): CardViewModel | null => {
  if (stage === 'transcribing' || stage === 'pending') return null;

  const answerReady = stage !== 'answer-streaming';
  const currentAnswer = answerAt('q2', answerReady ? 1 : clamp(answerFraction));
  const hasUsage = stage === 'answer-complete' || stage === 'usage-proof';

  return {
    cardId: CARD_ID,
    questionText: BYOK_QUESTION,
    answer: {
      ...currentAnswer,
      ...(hasUsage
        ? {
            provider: { id: 'deepseek', displayName: 'DeepSeek' },
            model: BYOK_DEEPSEEK_FLASH.apiId,
            usage: {
              input: BYOK_DEEPSEEK_USAGE.input,
              output: BYOK_DEEPSEEK_USAGE.output,
            },
          }
        : {}),
    },
    answerStatus: answerReady ? 'done' : 'partial',
    candidateAnswerText: BYOK_CANDIDATE_ANSWER,
    audioBindings: audioBindingsFor('q2'),
    isActive: true,
    ...(hasUsage
      ? {
          finalTokenUsage: BYOK_DEEPSEEK_USAGE,
          provider: { id: 'deepseek', displayName: 'DeepSeek' },
          model: BYOK_DEEPSEEK_FLASH.apiId,
          performance: {
            totalDurationMs: 4_620,
            firstTokenLatencyMs: 420,
            streamDeltaCount: 28,
            streamFallbackOccurred: false,
          },
        }
      : {}),
  };
};

/**
 * Frame-driven projection of the existing STT → pending → send → AI stream flow.
 * The E06 story owns these presentation phases; product data and screen components
 * remain shared with the existing interview implementation.
 */
export const buildByokInterviewViewState = (
  stage: ByokInterviewViewStage,
  progress = 1
): InterviewViewState => {
  const fraction = clamp(progress);
  // The recorder remains visibly active while the finalized question waits in
  // pending; that is the same live-STT state the existing interview UI uses.
  const listening = stage === 'transcribing' || stage === 'pending';
  const streaming = stage === 'answer-streaming';
  const activeCardId = listening ? cardIdFor('q1') : CARD_ID;
  const baseState = buildJourneyVideoState(
    listening ? 'listening' : 'answered',
    {
      activeCardId,
      typedText: listening ? partialTranscriptAt(fraction) : '',
      aiStreamLen: streaming ? Math.max(1, Math.round(320 * fraction)) : 320,
      sttLevel: listening ? 0.62 : 0,
      localVoicePulse: false,
    }
  );
  const base = buildJourneyViewState(baseState);
  const transcript = partialTranscriptAt(fraction);
  const transcriptComplete = listening && fraction >= 1;
  const card = cardAt(stage, fraction);
  const answer = card?.answer ?? answerAt('q2', fraction);
  const fieldStatus = answerFieldStatusAt(fraction);
  const previousCard = previousQuestionCard(listening);
  const partialAnswer = {
    summary: answer.summary,
    keyPoints: answer.keyPoints,
    explanation: answer.explanation,
    fieldStatus,
  };

  return {
    ...base,
    status: listening ? 'capturing' : streaming ? 'awaiting_ai' : 'generated',
    stt: listening
      ? transcriptComplete
        ? { status: 'listening', finalText: BYOK_QUESTION }
        : { status: 'listening', partialText: transcript }
      : { status: 'idle' },
    ai: streaming
      ? {
          status: 'streaming',
          generation: 1,
          question: BYOK_QUESTION,
          cardId: CARD_ID,
          partialAnswer,
          stream: {
            phase: 'streaming',
            partialAnswer,
            deltaCount: Math.max(
              1,
              Math.round(BYOK_ANSWER_MOCK.explanation.length / 8)
            ),
            firstDeltaAt: 420,
            lastDeltaAt: 420 + BYOK_ANSWER_MOCK.explanation.length * 4,
          },
        }
      : stage === 'answer-complete' || stage === 'usage-proof'
        ? {
            status: 'completed',
            generation: 1,
            question: BYOK_QUESTION,
            cardId: CARD_ID,
            answer: {
              ...BYOK_ANSWER_MOCK,
              provider: { id: 'deepseek', displayName: 'DeepSeek' },
              model: BYOK_DEEPSEEK_FLASH.apiId,
              usage: {
                unit: 'token',
                inputQuantity: BYOK_DEEPSEEK_USAGE.input,
                outputQuantity: BYOK_DEEPSEEK_USAGE.output,
              },
            },
            performance: {
              totalDurationMs: 4_620,
              firstTokenLatencyMs: 420,
              streamDeltaCount: 28,
              streamFallbackOccurred: false,
            },
          }
        : { status: 'idle' },
    ...(stage === 'pending' || transcriptComplete
      ? {
          pendingQuestion: {
            text: BYOK_QUESTION,
            source: 'stt' as const,
            timestamp: CAPTURED_AT,
          },
        }
      : {}),
    cards: {
      all: card ? [previousCard, card] : [previousCard],
      activeCardId,
      totalCount: card ? 2 : 1,
      hasMore: false,
    },
  };
};
