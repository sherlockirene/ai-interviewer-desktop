import {
  type CardAudioBindings,
  readAudioBindings,
} from 'renderer/application/domain/replay/audioBindings';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
// 把真实复习卡、Attempt 与复盘产物映射成已验收的 PracticeCard 展示模型。
import type {
  PracticeAttempt,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import type {
  PracticeCardDisplayModel,
  PracticeSpeechDisplayModel,
} from './reviewPlanDisplayModels';
import {
  formatReviewPlanDate,
  reviewPlanModelText,
} from './reviewPlanModelText';

/** 把 Attempt 音频引用恢复成现有音频证据组件可读的绑定。 */
const mapAttemptAudioBindings = (
  /** 一次历史练习记录。 */ attempt: PracticeAttempt
): CardAudioBindings => ({
  questionSource: [],
  candidateAnswerSource: attempt.audioBindings.map(binding => ({
    segmentId: binding.segmentId,
    audioParty: 'local',
    semanticRole: 'candidate_answer_source',
    durationSec: binding.durationSec,
    effectiveSpeechSec: binding.effectiveSpeechSec,
    outputKind: 'compact',
    processingState: { status: 'ready', version: 1 },
    processingVersion: 1,
    storageRef: binding.storageRef,
    capturedAt: binding.capturedAt,
    boundAt: binding.boundAt,
    captureConfig: {},
    transcription: binding.transcriptionText
      ? {
          status: 'ready',
          providerId: binding.providerId,
          text: binding.transcriptionText,
          textAppliedAt: binding.transcriptionAppliedAt,
        }
      : undefined,
  })),
});

/** 生产专注复习展示映射参数。 */
export interface BuildPracticeSessionDisplayModelInput {
  /** 当前真实卡片。 */
  card: ReviewPracticeCard;
  /** 当前计划标识。 */
  planId: string;
  /** 今日队列卡片标识。 */
  queueCardIds: string[];
  /** 当前稳定队列项的显式索引；同一卡片补救再次入队时必须提供。 */
  currentQueueIndex?: number;
  /** 当前真实草稿 Attempt。 */
  currentAttempt: PracticeAttempt;
  /** 已持久化的历史练习记录。 */
  attempts: PracticeAttempt[];
  /** 当前选中的回答记录。 */
  selectedAttemptId: string;
  /** 参考答案是否已经揭晓。 */
  revealed: boolean;
  /** 揭晓时是否请求 AI 复盘。 */
  generateAiReview: boolean;
  /** 当前阶段是否包含依赖 AI 复盘的退出条件。 */
  requiresAiReviewForStage?: boolean;
  /** 编辑器即时草稿，仅用于判断 AI 复盘可用性，不替代 Attempt 真相源。 */
  answerTextForAvailability?: string;
  /** Attempt 对应的持久化或生成中复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
  /** 当前用户选择的四级自评。 */
  selectedRating: NonNullable<PracticeAttempt['selfRating']> | null;
  /** 已由复习语音服务归一化的展示状态。 */
  speech: PracticeSpeechDisplayModel;
  /** 专注作答或只读查看历次回答。 */
  interactionMode?: 'practice' | 'detail';
}

/** 将真实卡片和历史 Attempt 映射为 PracticeCard 展示模型。 */
export const buildPracticeSessionDisplayModel = (
  input: BuildPracticeSessionDisplayModelInput
): PracticeCardDisplayModel => {
  const isDetail = input.interactionMode === 'detail';
  const currentIndex = Math.max(
    0,
    input.currentQueueIndex ?? input.queueCardIds.indexOf(input.card.cardId)
  );
  const hasAnswerText =
    (
      input.answerTextForAvailability ??
      input.currentAttempt.answerText ??
      ''
    ).trim().length > 0;
  const historicalAttempts = input.attempts.filter(
    attempt => attempt.id !== input.currentAttempt.id
  );
  const historicalItems = [...historicalAttempts]
    .sort((left, right) => right.startedAt - left.startedAt)
    .map((attempt, index) => ({
      id: attempt.id,
      startedAt: attempt.startedAt,
      label: reviewPlanModelText(
        'legacy.practiceSession.historicalAttempt',
        '第 {{index}} 次 · {{date}}',
        {
          index: historicalAttempts.length - index,
          date: formatReviewPlanDate(new Date(attempt.startedAt)),
        }
      ),
      status:
        attempt.status === 'completed' ? ('done' as const) : ('idle' as const),
      isCurrent: false,
      answerText: attempt.answerText ?? '',
      audioBindings: mapAttemptAudioBindings(attempt),
      contentVersionLabel: reviewPlanModelText(
        'legacy.practiceSession.referenceVersion',
        '参考答案版本 {{version}}',
        { version: attempt.cardSnapshot.contentVersion }
      ),
      detailRows: [
        attempt.selfRating
          ? reviewPlanModelText(
              'legacy.practiceSession.selfRating',
              '自评：{{rating}}',
              { rating: attempt.selfRating }
            )
          : reviewPlanModelText(
              'legacy.practiceSession.noSelfRating',
              '尚无自评'
            ),
        attempt.planId
          ? reviewPlanModelText(
              'legacy.practiceSession.sourcePlan',
              '来源计划：{{planId}}',
              { planId: attempt.planId }
            )
          : reviewPlanModelText(
              'legacy.practiceSession.freePractice',
              '自由练习'
            ),
      ],
      review: input.reviewsByAttemptId[attempt.id],
      selfRating: attempt.selfRating,
    }));
  const currentItem = {
    id: input.currentAttempt.id,
    startedAt: input.currentAttempt.startedAt,
    label: isDetail
      ? input.attempts.length > 0
        ? reviewPlanModelText(
            'legacy.practiceSession.answerAttempt',
            '第 {{index}} 次回答',
            { index: historicalItems.length + 1 }
          )
        : reviewPlanModelText(
            'legacy.practiceSession.noHistory',
            '尚无历史回答'
          )
      : reviewPlanModelText(
          'legacy.practiceSession.answerAttempt',
          '第 {{index}} 次回答',
          { index: historicalItems.length + 1 }
        ),
    status: 'idle' as const,
    isCurrent: !isDetail,
    answerText: input.currentAttempt.answerText ?? '',
    audioBindings: mapAttemptAudioBindings(input.currentAttempt),
    contentVersionLabel: reviewPlanModelText(
      'legacy.practiceSession.referenceVersion',
      '参考答案版本 {{version}}',
      { version: input.card.contentVersion }
    ),
    detailRows: isDetail
      ? [
          reviewPlanModelText(
            'legacy.practiceSession.sourcePlan',
            '来源计划：{{planId}}',
            { planId: input.currentAttempt.planId ?? input.planId }
          ),
        ]
      : [
          reviewPlanModelText(
            'legacy.practiceSession.currentPlan',
            '当前计划：{{planId}}',
            { planId: input.planId }
          ),
          reviewPlanModelText(
            'legacy.practiceSession.draftSaved',
            '草稿已自动保存'
          ),
        ],
    review: input.reviewsByAttemptId[input.currentAttempt.id],
    selfRating: input.selectedRating ?? input.currentAttempt.selfRating,
  };
  return {
    status: 'ready',
    card: {
      id: input.card.cardId,
      sourceLabel: input.card.sourceSessionId
        ? reviewPlanModelText(
            'legacy.practiceSession.sourceInterview',
            '来源面试：{{sessionId}}',
            { sessionId: input.card.sourceSessionId }
          )
        : reviewPlanModelText(
            'legacy.practiceSession.standaloneCard',
            '独立复习卡片'
          ),
      questionText: input.card.questionText,
      audioBindings: readAudioBindings(input.card.metadata),
      summary: input.card.summary,
      keyPoints: input.card.keyPoints,
      explanation: input.card.explanation,
      contentVersion: input.card.contentVersion,
    },
    queueProgress: {
      current: currentIndex + 1,
      total: Math.max(1, input.queueCardIds.length),
      remainingMinutes:
        Math.max(1, input.queueCardIds.length - currentIndex) * 4,
    },
    referenceVisibility: input.revealed ? 'revealed' : 'hidden',
    reviewPreference: {
      generateAiReview: hasAnswerText && input.generateAiReview,
      canGenerateAiReview: hasAnswerText,
      unavailableReason: hasAnswerText
        ? undefined
        : reviewPlanModelText(
            'legacy.practiceSession.answerRequired',
            '填写回答文字后可生成 AI 复盘'
          ),
      stageRequirementNotice: input.requiresAiReviewForStage
        ? reviewPlanModelText(
            'legacy.practiceSession.stageRequirement',
            '当前阶段包含 AI 评分目标；取消后仍可保存，但本次不会推进该条件。'
          )
        : undefined,
    },
    attemptHistory: {
      selectedAttemptId: input.selectedAttemptId,
      items: [currentItem, ...historicalItems],
    },
    speech: input.speech,
    rating: {
      selectedRating: input.selectedRating,
      canSubmit: input.selectedRating !== null,
      answerEvidence: hasAnswerText
        ? 'text'
        : input.currentAttempt.audioBindings.length > 0
          ? 'audio_only'
          : 'none',
    },
    attemptCount: isDetail ? input.attempts.length : historicalItems.length,
    statusMessage: isDetail
      ? reviewPlanModelText(
          'legacy.practiceSession.readOnlyDetail',
          '当前为只读卡片详情；额外练习请从自主强化入口开始。'
        )
      : reviewPlanModelText(
          'legacy.practiceSession.draftProgress',
          '回答草稿会自动保存；完成后按今日队列顺序推进。'
        ),
  };
};
