import { createI18nTextProxy } from 'i18n/proxyText';
import type { InterviewContextUsage } from 'lib/ai/taskSpecs/interviewContextUsage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getReviewPlanRuntime } from 'renderer/application/runtime/bootstrap/reviewPlanRuntime';
import { usePracticeSpeechSession } from 'renderer/features/reviewPlan/hooks/usePracticeSpeechSession';
import { PracticeAutoAnswerContext } from 'renderer/features/reviewPlan/ui/practice/PracticeAutoAnswerContext';
import { PracticeSpeechControls } from 'renderer/features/reviewPlan/ui/practice/PracticeSpeechControls';
import 'renderer/features/reviewPlan/ui/practice/PracticeCard.css';
import { reportReviewSpeechIssue } from 'renderer/application/domain/reviewPlan/reviewSpeechNotifications';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import {
  type ReviewQuestionSpeechRuntime,
  createReviewQuestionSpeechRuntime,
} from 'renderer/application/runtime/factories/createReviewQuestionSpeechRuntime';
import { useQuestionSpeech } from 'renderer/features/speech/hooks/useQuestionSpeech';
import { ReviewQuestionSpeechControls } from 'renderer/features/speech/ui/ReviewQuestionSpeechControls';
import { TokenUsageDisplay } from 'renderer/shared/ui/StatusBar/tokenUsageDisplay';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { InterviewCard } from 'shared/interview-replay/types';
import { ContextUsageIndicator } from '../answerArea/ContextUsageIndicator';
import { CandidateAnswerEditor } from '../replayReview/CandidateAnswerEditor';

const TEXT = createI18nTextProxy('interview', 'mockSession', {
  question: 'Question',
  questionUsage: 'Question generation',
  placeholder: 'Enter your answer or start speaking',
  submit: 'Submit answer',
  submitting: 'Preparing next question…',
  stopGeneration: 'Stop generation',
  retry: 'Retry',
  end: 'End interview',
  error: 'Unable to continue. Please try again.',
  repeatedQuestion:
    'The model repeated a previous question. Your answer is saved; please try again.',
  nextQuestionMissing:
    'Your answer is saved, but the next question was not created. Please try again.',
  answerRequired: 'Please provide an answer before continuing.',
  reviewUncertain:
    'The review did not provide enough evidence for the next question. Please add detail or retry.',
});

/** 模拟面试进行中所需的题卡与动作。 */
export interface MockInterviewSessionProps {
  /** 当前题卡。 */ card: InterviewCard;
  /** 保存当前题回答。 */ onSave: (
    cardId: string,
    text: string
  ) => Promise<void>;
  /** 保存回答并请求下一题。 */ onSubmit: (
    cardId: string,
    text: string
  ) => Promise<void>;
  /** 保存会话结束状态。 */ onEnd: () => Promise<void>;
  /** 是否正在生成下一题。 */ generating: boolean;
  /** 中文：停止当前题正在运行的复盘或出题请求。 */ onStop?: () => void;
  /** 中文：当前会话保存的请求失败原因。 */ generationError?: string;
}

/** 使用真实题卡和已有回答编辑器展示模拟作答。 */
export function MockInterviewSession({
  card,
  onSave,
  onSubmit,
  onEnd,
  generating,
  onStop,
  generationError,
}: MockInterviewSessionProps) {
  const storedContext = card.metadata?.contextUsage as
    | InterviewContextUsage
    | undefined;
  const contextUsage =
    storedContext &&
    typeof storedContext.interviewContext === 'boolean' &&
    typeof storedContext.shortTermTurns === 'number' &&
    typeof storedContext.knowledgeChunks === 'number' &&
    storedContext.estimatedTokens
      ? storedContext
      : undefined;
  const initial =
    typeof card.metadata?.candidateAnswerText === 'string'
      ? card.metadata.candidateAnswerText
      : '';
  const [editorValue, setEditorValue] = useState(initial);
  const draftRef = useRef(initial);
  const [busy, setBusy] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [regenerationFailed, setRegenerationFailed] = useState(false);
  const speechGeneration = useRef(0);
  const [error, setError] = useState<
    | 'generic'
    | 'repeated'
    | 'missing'
    | 'answerRequired'
    | 'reviewUncertain'
    | null
  >(null);
  const service = useMemo(
    () => getReviewPlanRuntime().createPracticeSpeechService(),
    []
  );
  const appendSpeech = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      const next = [draftRef.current, text].filter(Boolean).join('\n');
      draftRef.current = next;
      await onSave(card.cardId, next);
      setEditorValue(next);
    },
    [card.cardId, onSave]
  );
  const practiceSpeech = usePracticeSpeechSession({ service, appendSpeech });
  const speechCardId = useRef(card.cardId);
  speechCardId.current = card.cardId;
  const speechRuntime = useRef<ReviewQuestionSpeechRuntime | null>(null);
  const createSpeechRuntime = useCallback(() => {
    const runtime = createReviewQuestionSpeechRuntime(
      () => speechCardId.current,
      { useCurrentVoice: true }
    );
    speechRuntime.current = runtime;
    return runtime;
  }, []);
  const target = useMemo(
    () => ({
      scopeKey: card.interviewId,
      questionKey: card.cardId,
      intent: { text: card.questionText },
    }),
    [card.interviewId, card.cardId, card.questionText]
  );
  const questionSpeech = useQuestionSpeech({
    target,
    blocked: practiceSpeech.speech.captureStatus === 'capturing',
    createRuntime: createSpeechRuntime,
  });
  const autoRead = useSettingsStore(state => state.ttsAutoReadEnabled);
  const autoAnswer = useSettingsStore(state => state.practiceAutoAnswerEnabled);
  const started = useRef<string | null>(null);
  const played = useRef<string | null>(null);
  const playback = useRef<string | null>(null);
  useEffect(() => {
    speechGeneration.current++;
    setRegenerating(false);
    setRegenerationFailed(false);
    draftRef.current = initial;
    setEditorValue(initial);
    setError(null);
  }, [card.cardId]);
  useEffect(
    () => () => {
      speechGeneration.current++;
    },
    []
  );
  useEffect(() => {
    if (generating || busy || !autoRead || played.current === card.cardId)
      return;
    let cancelled = false;
    // 严格模式会重建朗读服务；只在稳定挂载后标记已播放。
    queueMicrotask(() => {
      if (cancelled) return;
      played.current = card.cardId;
      void questionSpeech.onPlay();
    });
    return () => {
      cancelled = true;
    };
  }, [autoRead, busy, generating, card.cardId, questionSpeech.onPlay]);
  useEffect(() => {
    if (questionSpeech.status === 'playing') playback.current = card.cardId;
    if (
      generating ||
      busy ||
      !autoAnswer ||
      started.current === card.cardId ||
      practiceSpeech.speech.availability !== 'available'
    )
      return;
    if (
      autoRead &&
      !(playback.current === card.cardId && questionSpeech.status === 'idle')
    )
      return;
    started.current = card.cardId;
    void practiceSpeech.toggleCapture();
  }, [
    autoAnswer,
    autoRead,
    busy,
    generating,
    card.cardId,
    questionSpeech.status,
    practiceSpeech.speech.availability,
    practiceSpeech.toggleCapture,
  ]);
  const run = async (end: boolean) => {
    if (busy || generating) return;
    setBusy(true);
    setError(null);
    try {
      started.current = card.cardId;
      questionSpeech.onStop();
      await practiceSpeech.stopForReveal();
      if (end) {
        await onSave(card.cardId, draftRef.current);
        await onEnd();
      } else await onSubmit(card.cardId, draftRef.current);
    } catch (cause) {
      const nextError =
        cause instanceof Error && cause.message === 'candidate_answer_required'
          ? 'answerRequired'
          : cause instanceof Error &&
              (cause.message === 'question_direction_uncertain' ||
                cause.message === 'mock_review_not_ready')
            ? 'reviewUncertain'
            : cause instanceof Error &&
                cause.message === 'mock_question_repeated'
              ? 'repeated'
              : cause instanceof Error &&
                  cause.message === 'mock_question_not_created'
                ? 'missing'
                : 'generic';
      setError(nextError);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      data-testid="mock-interview-session"
      className="mx-auto w-full max-w-5xl px-6 py-6"
    >
      <div>
        <div
          data-testid="mock-question-toolbar"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <span className="text-sm text-[var(--ui-text-secondary)]">
            {TEXT.question}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <ReviewQuestionSpeechControls
              followSelectedVoice
              state={{
                ...questionSpeech,
                onPlay: async () => {
                  setRegenerationFailed(false);
                  await questionSpeech.onPlay();
                },
                status: regenerating
                  ? 'synthesizing'
                  : regenerationFailed
                    ? 'error'
                    : questionSpeech.status,
                onStop: () => {
                  speechGeneration.current++;
                  speechRuntime.current?.cancelRegenerate(card.cardId);
                  setRegenerating(false);
                  questionSpeech.onStop();
                },
                autoReadEnabled: autoRead,
                onAutoReadChange: enabled => {
                  if (!enabled) questionSpeech.onStop();
                  useSettingsStore.setState({ ttsAutoReadEnabled: enabled });
                },
                onRegenerate: async () => {
                  if (
                    regenerating ||
                    practiceSpeech.speech.captureStatus === 'capturing'
                  )
                    return;
                  const token = ++speechGeneration.current;
                  questionSpeech.onStop();
                  setRegenerating(true);
                  setRegenerationFailed(false);
                  try {
                    await speechRuntime.current?.regenerate(card.cardId);
                    if (token === speechGeneration.current)
                      await questionSpeech.onPlay();
                  } catch {
                    if (token === speechGeneration.current) {
                      setRegenerationFailed(true);
                      reportReviewSpeechIssue(
                        getNotificationRuntime().center,
                        'tts_regeneration_failed'
                      );
                    }
                  } finally {
                    if (token === speechGeneration.current)
                      setRegenerating(false);
                  }
                },
              }}
            />
            <button
              type="button"
              disabled={busy || generating}
              onClick={() => void run(true)}
              className="mock-end-action min-h-9 rounded-lg px-3 text-sm font-medium transition-colors disabled:opacity-50"
            >
              {TEXT.end}
            </button>
          </div>
        </div>
        <h1 className="mt-4 text-3xl text-[var(--ui-text-primary)]">
          {card.questionText}
        </h1>
      </div>
      <div className="mt-8" data-reveal-emphasis="true">
        <PracticeAutoAnswerContext.Provider
          value={{
            enabled: autoAnswer,
            setEnabled: enabled =>
              useSettingsStore.setState({ practiceAutoAnswerEnabled: enabled }),
            reading:
              questionSpeech.status === 'playing' ||
              questionSpeech.status === 'synthesizing',
          }}
        >
          <CandidateAnswerEditor
            cardId={card.cardId}
            layout="practice"
            placeholder={TEXT.placeholder}
            value={editorValue}
            readOnly={busy || generating}
            acceptExternalAppend
            partialTranscript={practiceSpeech.speech.partialTranscript}
            onSave={onSave}
            onDraftChange={(_, text) => {
              draftRef.current = text;
            }}
            audioEvidence={
              busy || generating ? undefined : (
                <PracticeSpeechControls
                  speech={practiceSpeech.speech}
                  isStopping={practiceSpeech.isStopping}
                  onSelectDevice={device =>
                    void practiceSpeech.selectDevice(device)
                  }
                  onToggleCapture={() => {
                    started.current = card.cardId;
                    if (practiceSpeech.speech.captureStatus !== 'capturing')
                      questionSpeech.onStop();
                    void practiceSpeech.toggleCapture();
                  }}
                  onRetryAvailability={() => practiceSpeech.detect()}
                  onSubmitBufferedAudio={() =>
                    void practiceSpeech.submitBuffered()
                  }
                />
              )
            }
          />
        </PracticeAutoAnswerContext.Provider>
      </div>
      <div
        data-testid="mock-answer-actions"
        className="mt-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="min-w-0 flex-1">
          <TokenUsageDisplay
            usage={card.finalTokenUsage}
            provider={card.provider}
            model={card.model}
            performance={card.performance}
            footerContent={
              card.finalTokenUsage || contextUsage ? (
                <span className="inline-flex flex-wrap items-center gap-2">
                  <span>{TEXT.questionUsage}</span>
                  {contextUsage ? (
                    <ContextUsageIndicator usage={contextUsage} />
                  ) : null}
                </span>
              ) : undefined
            }
          />
        </div>
        <div className="ml-auto flex items-center justify-end">
          {generating && onStop && (
            <button
              type="button"
              onClick={onStop}
              className="mr-3 rounded-lg border border-[var(--ui-border)] px-4 py-3 text-[var(--ui-text-secondary)]"
            >
              {TEXT.stopGeneration}
            </button>
          )}
          <button
            type="button"
            disabled={busy || generating}
            onClick={() => void run(false)}
            className="mock-primary-action min-h-10 rounded-lg px-5 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {busy || generating
              ? TEXT.submitting
              : generationError || error
                ? TEXT.retry
                : TEXT.submit}
          </button>
        </div>
      </div>
    </section>
  );
}
