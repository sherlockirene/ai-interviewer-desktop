import { createI18nTextProxy } from 'i18n/proxyText';
// 使用现有 QA、生产音频和单卡复盘组件编排专注复习正常生命周期。
import type { ReactNode } from 'react';
import type { BoundAudioTranscriptionState } from 'renderer/application/domain/replay/audioBindings';
import { AnswerArea, QuestionArea } from 'renderer/features/interview/ui';
import { CardViewport } from 'renderer/features/interview/ui/interviewOverlay/CardViewport';
import { CandidateAnswerEditor } from 'renderer/features/interview/ui/replayReview/CandidateAnswerEditor';
import type { CardAudioBindingPlaybackState } from 'renderer/features/interview/ui/replayReview/CardAudioBindingsSummary';
import type {
  PracticeAudioAction,
  PracticeCardDisplayModel,
} from '../../model/reviewPlanDisplayModels';
import { PracticeAttemptReviewItem } from './PracticeAttemptReviewItem';
import { PracticeAudioEvidence } from './PracticeAudioEvidence';
import {
  PracticeRatingControls,
  type PracticeRatingValue,
} from './PracticeRatingControls';
import { PracticeRevealControls } from './PracticeRevealControls';
import { PracticeSpeechControls } from './PracticeSpeechControls';
import './PracticeCard.css';

/** 揭晓参考答案时冻结的用户选择。 */
export interface PracticeRevealOptions {
  /** 是否同时生成当前 Attempt 的单卡 AI 复盘。 */
  generateAiReview: boolean;
}

/** 专注复习卡参数。 */
export interface PracticeCardProps {
  /** 已完成来源映射的单张复习卡展示模型。 */
  model: PracticeCardDisplayModel;
  /** 问题标题栏的辅助操作，由容器提供，揭晓后隐藏。 */
  questionActions?: ReactNode;
  /** 用户编辑当前 Attempt 的实际回答文字。 */
  onAnswerChange: (attemptId: string, text: string) => void;
  /** 用户每次输入时立即同步当前内存草稿。 */
  onAnswerDraftChange?: (attemptId: string, text: string) => void;
  /** 用户切换复习专用输入设备。 */
  onSelectDevice: (deviceId: string) => void;
  /** 用户开始或结束复习录音。 */
  onToggleCapture: () => void;
  /** 用户把累积的本地音频提交给非实时识别能力。 */
  onSubmitBufferedAudio: () => void;
  /** 用户清空累积模式中尚未提交的音频。 */
  onClearBufferedAudio?: () => void;
  /** 用户播放、暂停或跳转累积音频预览。 */
  onPreviewBufferedAudio?: (input: {
    /** 播放或暂停。 */
    mode: 'play' | 'pause';
    /** 可选预览起点。 */
    startSeconds?: number;
  }) => void;
  /** 静音达到既有阈值后提交并继续捕获。 */
  onAutoSubmitBufferedAudio?: () => void;
  /** 用户重新检测复习语音能力和输入设备。 */
  onRetrySpeechAvailability: () => void | Promise<void>;
  /** 用户对原卡或 Attempt 音频执行生产级操作。 */
  onAudioAction: (action: PracticeAudioAction) => void;
  /** 用户修改揭晓时是否生成 AI 复盘。 */
  onSetGenerateAiReview: (enabled: boolean) => void;
  /** 用户立即揭晓参考答案，并冻结复盘选择。 */
  onRevealReference: (options: PracticeRevealOptions) => void;
  /** 用户从 Docker 切换当前卡片的历次回答。 */
  onSelectAttempt: (attemptId: string) => void;
  /** 用户为未复盘或失败的 Attempt 补生成复盘。 */
  onRetryAttemptReview: (attemptId: string) => void;
  /** 用户取消当前 Attempt 正在进行的复盘。 */
  onCancelAttemptReview?: (attemptId: string) => void;
  /** 用户选择四级自评。 */
  onSelectRating: (rating: PracticeRatingValue) => void;
  /** 用户保存本次 Attempt 并推进下一张。 */
  onSubmitAndAdvance: () => void | Promise<void>;
  /** 空回答稍后再答：放弃草稿并前进，不改变 FSRS。 */
  onPostponeAndAdvance?: () => void;
  /** 空回答明确标记未掌握：按 Again 更新 FSRS 后前进。 */
  onMarkUnmasteredAndAdvance?: () => void;
  /** 每段音频的生产播放状态。 */
  audioPlaybackStateBySegmentId?: Record<string, CardAudioBindingPlaybackState>;
  /** 实时 STT 生命周期；非 idle 时文件转写不可用。 */
  sttStatus?: 'idle' | 'starting' | 'listening' | 'stopping';
  isRevealing?: boolean;
  isStoppingSpeech?: boolean;
  revealFailed?: boolean;
  hasAnswerDraft?: boolean;
  /** 当前复习音频转写任务。 */
  audioTranscriptionState?: BoundAudioTranscriptionState;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.practiceCard', {
  attemptTimeline: 'Answer history',
  attemptTimelinePosition: 'Historical answer {current}/{total}',
  attemptTimelinePreview: 'Answer record',
  answerTitle: 'Your answer',
  answerPlaceholder:
    'Type your answer or start speaking.',
  viewport: 'Focused review question card',
});

/** 把原卡、本次回答、历次证据与单卡复盘收敛为同一张复习卡。 */
export const PracticeCard = ({
  model,
  questionActions,
  onAnswerChange,
  onAnswerDraftChange,
  onSelectDevice,
  onToggleCapture,
  onSubmitBufferedAudio,
  onClearBufferedAudio,
  onPreviewBufferedAudio,
  onAutoSubmitBufferedAudio,
  onRetrySpeechAvailability,
  onAudioAction,
  onSetGenerateAiReview,
  onRevealReference,
  onSelectAttempt,
  onRetryAttemptReview,
  onCancelAttemptReview,
  onSelectRating,
  onSubmitAndAdvance,
  onPostponeAndAdvance,
  onMarkUnmasteredAndAdvance,
  audioPlaybackStateBySegmentId,
  sttStatus = 'idle',
  isRevealing = false,
  isStoppingSpeech = false,
  revealFailed = false,
  hasAnswerDraft,
  audioTranscriptionState,
}: PracticeCardProps) => {
  const attempts = model.attemptHistory.items;
  const selectedAttempt =
    attempts.find(
      attempt => attempt.id === model.attemptHistory.selectedAttemptId
    ) ?? attempts[0];

  if (!selectedAttempt) return null;

  const referenceAnswer = {
    summary: model.card.summary ?? '',
    keyPoints: model.card.keyPoints ?? [],
    explanation: model.card.explanation,
  };
  // Attempt 真相源按最新优先保存；揭晓后的 Docker 作为时间轴从首次到最近展示。
  const chronologicalAttempts = [...attempts].reverse();
  const selectedAttemptIndex = Math.max(
    0,
    chronologicalAttempts.findIndex(
      attempt => attempt.id === selectedAttempt.id
    )
  );
  const timelineItems = chronologicalAttempts.map((attempt, index) => ({
    absoluteIndex: index + 1,
    cardId: attempt.id,
    questionPreview: attempt.label,
    status: attempt.status,
  }));
  const isRevealed = model.referenceVisibility === 'revealed';
  const isEditableAttempt = selectedAttempt.isCurrent;
  const isSelectedAttemptReviewGenerating =
    selectedAttempt.review?.status === 'generating';
  const questionAudio = (
    <PracticeAudioEvidence
      bindings={model.card.audioBindings}
      collapsedByDefault
      compact
      onAudioAction={onAudioAction}
      owner={{ kind: 'card', cardId: model.card.id }}
      playbackStateBySegmentId={audioPlaybackStateBySegmentId}
      slot="questionSource"
      sttStatus={sttStatus}
      transcriptionState={audioTranscriptionState}
    />
  );
  const editableAnswerAudio = (
    <div className="space-y-2">
      <PracticeAudioEvidence
        bindings={selectedAttempt.audioBindings}
        collapsedByDefault
        onAudioAction={onAudioAction}
        owner={{
          kind: 'practice-attempt',
          attemptId: selectedAttempt.id,
          cardId: model.card.id,
        }}
        playbackStateBySegmentId={audioPlaybackStateBySegmentId}
        slot="candidateAnswerSource"
        sttStatus={sttStatus}
        transcriptionState={audioTranscriptionState}
      />
      {isEditableAttempt ? (
        <PracticeSpeechControls
          disabled={isRevealing}
          isStopping={isStoppingSpeech}
          onSelectDevice={onSelectDevice}
          onSubmitBufferedAudio={onSubmitBufferedAudio}
          onClearBufferedAudio={onClearBufferedAudio}
          onPreviewBufferedAudio={onPreviewBufferedAudio}
          onAutoSubmitBufferedAudio={onAutoSubmitBufferedAudio}
          onToggleCapture={onToggleCapture}
          onRetryAvailability={onRetrySpeechAvailability}
          speech={model.speech}
        />
      ) : null}
    </div>
  );

  return (
    <section
      className="h-auto w-full min-w-0"
      data-practice-card={model.card.id}
      data-practice-reference-visibility={isRevealed ? 'revealed' : 'hidden'}
      data-reveal-emphasis={sttStatus === 'listening' || Boolean(hasAnswerDraft ?? selectedAttempt.answerText) || (model.speech.mode === 'continuous_session' && Boolean(model.speech.partialTranscript)) ? 'true' : 'false'}
    >
      <CardViewport
        activeCardIndex={selectedAttemptIndex}
        cardCount={attempts.length}
        contentScrollMode="page"
        isSingleCard={attempts.length === 1}
        onSelectCardIndex={index => {
          const attempt = chronologicalAttempts[index];
          if (attempt) onSelectAttempt(attempt.id);
        }}
        showTimeline={isRevealed}
        timelineItems={timelineItems}
        timelineLabel={TEXT.attemptTimeline}
        timelinePositionLabel={TEXT.attemptTimelinePosition}
        timelinePreviewLabel={TEXT.attemptTimelinePreview}
        totalCount={attempts.length}
        viewportLabel={TEXT.viewport}
      >
        <div
          data-practice-answer-layout={isRevealed ? 'revealed' : 'answering'}
        >
          <QuestionArea
            cardActions={!isRevealed ? questionActions : undefined}
            audioEvidence={questionAudio}
            finalizedQuestion={model.card.questionText}
            interactionMode="readonly"
            onGenerateAnswer={() => undefined}
            surfaceVariant="qa-card"
          />

          {!isRevealed ? (
            <CandidateAnswerEditor
              acceptExternalAppend
              audioEvidence={editableAnswerAudio}
              cardId={selectedAttempt.id}
              layout="practice"
              onSave={(_attemptId, text) =>
                onAnswerChange(selectedAttempt.id, text)
              }
              onDraftChange={(_attemptId, text) =>
                onAnswerDraftChange?.(selectedAttempt.id, text)
              }
              title={TEXT.answerTitle}
              placeholder={TEXT.answerPlaceholder}
              readOnly={!isEditableAttempt || isRevealing}
              partialTranscript={
                model.speech.mode === 'continuous_session'
                  ? model.speech.partialTranscript
                  : undefined
              }
              value={selectedAttempt.answerText}
            />
          ) : null}

          {!isRevealed ? (
            <PracticeRevealControls
              isRevealing={isRevealing}
              revealFailed={revealFailed}
              canGenerateAiReview={
                model.reviewPreference.canGenerateAiReview ?? true
              }
              generateAiReview={model.reviewPreference.generateAiReview}
              onReveal={() =>
                onRevealReference({
                  generateAiReview: model.reviewPreference.generateAiReview,
                })
              }
              onSetGenerateAiReview={onSetGenerateAiReview}
              stageRequirementNotice={
                model.reviewPreference.stageRequirementNotice
              }
            />
          ) : null}

          {isRevealed ? (
            <PracticeAttemptReviewItem
              audioPlaybackStateBySegmentId={audioPlaybackStateBySegmentId}
              attempt={selectedAttempt}
              audioTranscriptionState={audioTranscriptionState}
              cardId={model.card.id}
              onAudioAction={onAudioAction}
              onAnswerChange={onAnswerChange}
              onAnswerDraftChange={onAnswerDraftChange}
              onCancelReview={onCancelAttemptReview}
              onRetryReview={onRetryAttemptReview}
              referenceContent={
                <AnswerArea
                  aiStatus="completed"
                  answer={referenceAnswer}
                  defaultExplanationOpen
                  surfaceVariant="qa-card"
                />
              }
              sttStatus={sttStatus}
            />
          ) : null}

        </div>
      </CardViewport>
      {isRevealed && selectedAttempt.isCurrent ? (
        <PracticeRatingControls
          isAiReviewGenerating={isSelectedAttemptReviewGenerating}
          onSelectRating={onSelectRating}
          onSubmitAndAdvance={onSubmitAndAdvance}
          onPostponeAndAdvance={onPostponeAndAdvance ?? (() => undefined)}
          onMarkUnmasteredAndAdvance={onMarkUnmasteredAndAdvance ?? (() => undefined)}
          rating={model.rating}
        />
      ) : null}
    </section>
  );
};
