import { createI18nTextProxy } from 'i18n/proxyText';
// 从计划队列加载真实卡片，并组合已经验收的专注复习问答卡片。
import * as React from 'react';
import { useSettingsPageActive } from 'renderer/app/SettingsPageNavigationFrame';
import { getReviewPlanRuntime } from 'renderer/application/runtime/bootstrap/reviewPlanRuntime';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { PracticeAutoAnswerContext } from './ui/practice/PracticeAutoAnswerContext';
import { useReviewQuestionSpeech } from 'renderer/features/speech/hooks/useReviewQuestionSpeech';
import { ReviewQuestionSpeechControls } from 'renderer/features/speech/ui/ReviewQuestionSpeechControls';
import type { PracticeAttempt } from 'shared/review-plan/types';
import { usePracticeAudioActions } from './hooks/usePracticeAudioActions';
import { usePracticeSpeechSession } from './hooks/usePracticeSpeechSession';
import { buildCardGrowthDisplayModel } from './model/cardGrowthMapper';
import { buildPracticeSessionDisplayModel } from './model/practiceSessionDisplayModel';
import { CardGrowthDetail } from './ui/growth/CardGrowthDetail';
import { useReviewPracticeSessionData } from './useReviewPracticeSessionData';
import { useReviewPracticeSessionReviewActions } from './useReviewPracticeSessionReviewActions';

const TEXT = createI18nTextProxy('reviewPlan', 'ui.practiceSession', {
  loading: '正在加载复习卡片…',
  missing: '这张复习卡片暂时不可用，请返回计划总览重新选择。',
  speechPending: '语音练习将在后续业务接入完成后启用。',
});

/** 独立专注页可调用的题内生命周期动作。 */
export interface ReviewPracticeSessionLifecycle {
  /** 停止当前语音捕获、等待音频写入并保存最新回答草稿。 */
  saveDraftAndStop: () => Promise<PracticeAttempt | undefined>;
}

/** 生产专注复习会话入口参数。 */
export interface ReviewPracticeSessionContainerProps {
  /** 当前计划版本冻结的单卡入池分数；旧计划缺失时不绘制基线。 */
  baselineScore?: number;
  /** 当前需要练习的真实卡片。 */
  cardId: string;
  /** 本次练习来源计划。 */
  planId: string;
  /** 本次练习依据的不可变计划版本，用于历史审计。 */
  planVersionId?: string;
  /** 当前阶段是否包含依赖 AI 单卡复盘的退出条件。 */
  requiresAiReviewForStage?: boolean;
  /** 正式排期、阶段强化、巩固一轮或模拟考试。 */
  practiceMode?: 'scheduled' | 'reinforcement' | 'consolidation' | 'exam';
  /** 专注作答或不创建 Attempt 的只读卡片详情。 */
  interactionMode?: 'practice' | 'detail';
  /** 当前计划今日队列中的有序卡片。 */
  queueCardIds: string[];
  /** 当前稳定队列项的显式索引；允许同一卡片以补救项再次出现。 */
  currentQueueIndex?: number;
  /** 完成后进入下一张；空值表示今日队列完成并返回总览。 */
  onAdvance?: (
    /** 队列中的下一张卡；空值表示本轮完成。 */ nextCardId: string | undefined,
    /** 刚刚完成的 Attempt，供总览短期高亮。 */ completedAttempt?: PracticeAttempt
  ) => void | Promise<void>;
  /** 队列推进持久化失败时交给页面展示可重试状态。 */
  onAdvanceError?: (error: unknown, completedAttempt: PracticeAttempt) => void;
  /** 当前草稿创建或更新时通知页面同步会话绑定。 */
  onAttemptChange?: (attempt: PracticeAttempt) => void;
  /** 向独立页面注册或释放停止语音并保存草稿的生命周期动作。 */
  onLifecycleReady?: (lifecycle: ReviewPracticeSessionLifecycle | null) => void;
  /** 页面壳已承载计划和返回动作时隐藏 Growth 内部会话栏。 */
  showSessionHeader?: boolean;
}

/** 加载真实卡片并保持揭晓、回答选择等纯展示交互。 */
export const ReviewPracticeSessionContainer = ({
  baselineScore,
  cardId,
  planId,
  planVersionId,
  requiresAiReviewForStage = false,
  practiceMode = 'scheduled',
  interactionMode = 'practice',
  queueCardIds,
  currentQueueIndex,
  onAdvance,
  onAdvanceError,
  onAttemptChange,
  onLifecycleReady,
  showSessionHeader = true,
}: ReviewPracticeSessionContainerProps) => {
  const runtime = React.useMemo(() => getReviewPlanRuntime(), []);
  const facade = runtime.facade;
  const service = React.useMemo(
    () => runtime.createPracticeAttemptService(),
    [runtime]
  );
  const speechService = React.useMemo(
    () => runtime.createPracticeSpeechService(),
    [runtime]
  );
  const {
    card,
    setCard,
    attempts,
    currentAttempt,
    setCurrentAttempt,
    currentAttemptRef,
    revealed,
    setRevealed,
    generateAiReview,
    setGenerateAiReview,
    answerTextForAvailability,
    setAnswerTextForAvailability,
    selectedAttemptId,
    setSelectedAttemptId,
    selectedRating,
    setSelectedRating,
    reviewsByAttemptId,
    setReviewsByAttemptId,
    nextReviewLabel,
    nextReviewAtTimestamp,
  } = useReviewPracticeSessionData({
    facade,
    service,
    cardId,
    planId,
    planVersionId,
    practiceMode,
    interactionMode,
    onAttemptChange,
  });
  const appendSpeech = React.useCallback(
    async (text: string, bindings: PracticeAttempt['audioBindings']) => {
      const attempt = currentAttemptRef.current;
      if (!attempt || (!text.trim() && bindings.length === 0)) return;
      const saved = await service.appendSpeech(attempt, { text, bindings });
      currentAttemptRef.current = saved;
      setCurrentAttempt(saved);
      setAnswerTextForAvailability(saved.answerText ?? '');
    },
    [service]
  );

  const practiceSpeech = usePracticeSpeechSession({
    service: speechService,
    appendSpeech,
    enabled: interactionMode === 'practice',
  });

  const isSettingsPage = useSettingsPageActive();
  const speechCard =
    !isSettingsPage && interactionMode === 'practice' && card?.cardId === cardId
      ? card
      : null;
  const questionSpeech = useReviewQuestionSpeech({
    card: speechCard,
    visitKey: JSON.stringify([
      planId,
      planVersionId ?? '',
      currentQueueIndex ?? queueCardIds.indexOf(cardId),
      cardId,
    ]),
    queueCardIds,
    queueIndex: currentQueueIndex ?? Math.max(0, queueCardIds.indexOf(cardId)),
    revealed: revealed || !speechCard,
    blocked: practiceSpeech.speech.captureStatus === 'capturing',
  });

  const autoAnswer = useSettingsStore(state => state.practiceAutoAnswerEnabled);
  const autoStartVisit = React.useRef<string | null>(null);
  const playbackVisit = React.useRef<string | null>(null);
  const visitKey = JSON.stringify([
    planId,
    planVersionId ?? '',
    currentQueueIndex ?? queueCardIds.indexOf(cardId),
    cardId,
  ]);
  React.useEffect(() => {
    if (!speechCard || revealed) return;
    if (questionSpeech.status === 'playing') playbackVisit.current = visitKey;
    if (!autoAnswer || !currentAttempt) return;
    const finished =
      playbackVisit.current === visitKey && questionSpeech.status === 'idle';
    const noRead = !questionSpeech.autoReadEnabled;
    if (
      (!finished && !noRead) ||
      autoStartVisit.current === visitKey ||
      practiceSpeech.speech.availability !== 'available' ||
      practiceSpeech.speech.captureStatus === 'capturing'
    )
      return;
    autoStartVisit.current = visitKey;
    void practiceSpeech.toggleCapture();
  }, [
    autoAnswer,
    speechCard,
    revealed,
    currentAttempt,
    questionSpeech.status,
    questionSpeech.autoReadEnabled,
    practiceSpeech.speech.availability,
    practiceSpeech.speech.captureStatus,
    visitKey,
    practiceSpeech.toggleCapture,
  ]);

  const { onCancelAttemptReview, onRevealReference, onRetryAttemptReview, isRevealing, revealFailed } =
    useReviewPracticeSessionReviewActions({
      service,
      cardId,
      card,
      attempts,
      currentAttempt,
      currentAttemptRef,
      setCurrentAttempt,
      reviewsByAttemptId,
      setReviewsByAttemptId,
      setGenerateAiReview,
      setRevealed,
      practiceSpeech,
    });

  const saveDraftAndStop = React.useCallback(async () => {
    autoStartVisit.current = visitKey;
    questionSpeech.onStop();
    await practiceSpeech.stopForReveal();
    const latestAttempt = currentAttemptRef.current;
    if (!latestAttempt) return undefined;
    const saved = await service.saveAnswer(
      latestAttempt,
      latestAttempt.answerText ?? ''
    );
    currentAttemptRef.current = saved;
    setCurrentAttempt(saved);
    onAttemptChange?.(saved);
    return saved;
  }, [
    onAttemptChange,
    practiceSpeech,
    questionSpeech.onStop,
    service,
    visitKey,
  ]);

  React.useEffect(() => {
    if (!onLifecycleReady) return undefined;
    onLifecycleReady({ saveDraftAndStop });
    return () => onLifecycleReady(null);
  }, [onLifecycleReady, saveDraftAndStop]);

  const practiceAudio = usePracticeAudioActions({
    card: card ?? undefined,
    attempts,
    currentAttempt: interactionMode === 'practice' ? currentAttempt : undefined,
    saveAttempt: value => facade.savePracticeAttempt(value),
    onAttemptUpdated: saved => {
      if (saved.id === currentAttemptRef.current?.id) {
        currentAttemptRef.current = saved;
        setCurrentAttempt(saved);
      }
    },
    onCardUpdated: async () => {
      const refreshed = await facade.getPracticeCard(cardId);
      setCard(refreshed);
    },
  });

  if (card === undefined || currentAttempt === undefined)
    return (
      <p className="p-6 text-xs text-[var(--ui-text-secondary)]">
        {TEXT.loading}
      </p>
    );
  if (card === null)
    return (
      <p className="p-6 text-xs text-[var(--ui-status-warning)]">
        {TEXT.missing}
      </p>
    );

  const model = buildPracticeSessionDisplayModel({
    card,
    planId,
    queueCardIds,
    currentQueueIndex,
    currentAttempt,
    attempts,
    selectedAttemptId,
    revealed,
    generateAiReview,
    requiresAiReviewForStage,
    answerTextForAvailability,
    reviewsByAttemptId,
    selectedRating,
    speech: practiceSpeech.speech,
    interactionMode,
  });
  return (
    <>
      <PracticeAutoAnswerContext.Provider
        value={{
          enabled: autoAnswer,
          setEnabled: value =>
            useSettingsStore.setState({ practiceAutoAnswerEnabled: value }),
          reading:
            questionSpeech.status === 'playing' ||
            questionSpeech.status === 'synthesizing',
        }}
      >
        <CardGrowthDetail
          questionActions={
            speechCard && !revealed ? (
              <ReviewQuestionSpeechControls state={questionSpeech} />
            ) : undefined
          }
          interactionMode={interactionMode}
          model={buildCardGrowthDisplayModel({
            practice: model,
            baselineScore,
            nextReviewLabel,
            nextReviewAtTimestamp,
          })}
          showSessionHeader={showSessionHeader}
          onPausePractice={() => {
            void onAdvance?.(undefined);
          }}
          onAnswerChange={async (_attemptId, text) => {
            const attempt = currentAttemptRef.current ?? currentAttempt;
            const saved = await service.saveAnswer(attempt, text);
            currentAttemptRef.current = saved;
            setCurrentAttempt(saved);
          }}
          onAnswerDraftChange={(_attemptId, text) => {
            const value = currentAttemptRef.current;
            if (value) {
              currentAttemptRef.current = { ...value, answerText: text };
              setAnswerTextForAvailability(text);
            }
          }}
          audioPlaybackStateBySegmentId={practiceAudio.playbackStateBySegmentId}
          audioTranscriptionState={practiceAudio.transcriptionState}
          isRevealing={isRevealing}
          isStoppingSpeech={practiceSpeech.isStopping}
          revealFailed={revealFailed}
          hasAnswerDraft={Boolean(answerTextForAvailability?.trim())}
          sttStatus={practiceSpeech.speech.captureStatus === 'capturing' ? 'listening' : 'idle'}
          onAudioAction={action => {
            if (
              interactionMode === 'detail' &&
              action.type !== 'PLAY_AUDIO_BINDING' &&
              action.type !== 'PAUSE_AUDIO_BINDING'
            )
              return;
            void practiceAudio.handleAction(action);
          }}
          onRetryAttemptReview={onRetryAttemptReview}
          onCancelAttemptReview={onCancelAttemptReview}
          onRetrySpeechAvailability={() => practiceSpeech.detect()}
          onRevealReference={options => {
            autoStartVisit.current = visitKey;
            questionSpeech.onStop();
            void onRevealReference(options);
          }}
          onSelectAttempt={setSelectedAttemptId}
          onSelectDevice={deviceId => {
            void practiceSpeech.selectDevice(deviceId);
          }}
          onSelectRating={setSelectedRating}
          onSetGenerateAiReview={setGenerateAiReview}
          onSubmitAndAdvance={async () => {
            if (!selectedRating) return;
            const latestAttempt = currentAttemptRef.current ?? currentAttempt;
            const completed = await service.complete(
              latestAttempt,
              selectedRating
            );
            const index = currentQueueIndex ?? queueCardIds.indexOf(cardId);
            try {
              await onAdvance?.(
                index >= 0 ? queueCardIds[index + 1] : undefined,
                completed
              );
            } catch (error) {
              onAdvanceError?.(error, completed);
            }
          }}
          onPostponeAndAdvance={async () => {
            const latestAttempt = currentAttemptRef.current ?? currentAttempt;
            const abandoned = await service.abandon(latestAttempt);
            const index = currentQueueIndex ?? queueCardIds.indexOf(cardId);
            try {
              await onAdvance?.(
                index >= 0 ? queueCardIds[index + 1] : undefined,
                abandoned
              );
            } catch (error) {
              onAdvanceError?.(error, abandoned);
            }
          }}
          onMarkUnmasteredAndAdvance={async () => {
            const latestAttempt = currentAttemptRef.current ?? currentAttempt;
            const completed = await service.complete(latestAttempt, 'again');
            const index = currentQueueIndex ?? queueCardIds.indexOf(cardId);
            try {
              await onAdvance?.(
                index >= 0 ? queueCardIds[index + 1] : undefined,
                completed
              );
            } catch (error) {
              onAdvanceError?.(error, completed);
            }
          }}
          onAutoSubmitBufferedAudio={() => {
            void practiceSpeech.autoSubmitBuffered();
          }}
          onClearBufferedAudio={() => {
            void practiceSpeech.clearBuffered();
          }}
          onPreviewBufferedAudio={input => {
            void practiceSpeech.previewBuffered(input);
          }}
          onSubmitBufferedAudio={() => {
            void practiceSpeech.submitBuffered();
          }}
          onToggleCapture={() => {
            if (isRevealing) return;
            autoStartVisit.current = visitKey;
            if (practiceSpeech.speech.captureStatus !== 'capturing') {
              questionSpeech.onStop();
            }
            void practiceSpeech.toggleCapture();
          }}
        />
      </PracticeAutoAnswerContext.Provider>
    </>
  );
};
