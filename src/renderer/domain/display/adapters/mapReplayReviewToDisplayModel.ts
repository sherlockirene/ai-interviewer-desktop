// Maps replay review content into the shared DisplayModel contract.

import { createI18nTextProxy } from 'i18n/proxyText';
import type {
  DisplayField,
  DisplayModel,
  DisplaySection,
} from '../DisplayModel';
export {
  mapReplayCardReviewToCandidateInsight,
  type ReplayCandidateCardInsightModel,
} from './candidateCardInsightAdapter';

const REPLAY_REVIEW_DISPLAY_LABELS_FALLBACK = {
  cardSection: '单卡复盘',
  sessionSection: '本轮复盘',
  intent: '考察意图',
  expectedCapabilities: '期望能力',
  reviewFocus: '复习重点',
  priority: '优先级',
  assessmentSection: '回答评价',
  correctness: '回答正确性',
  strengths: '回答优点',
  weaknesses: '回答不足',
  gapAnalysis: '差距分析',
  nextStepsSection: '后续改进',
  improvementAdvice: '改进建议',
  summarySection: '本轮复盘',
  overallSummary: '总体结论',
  capabilitiesSection: '能力主题',
  capabilityThemes: '能力主题',
  sessionAssessmentSection: '整体评价',
  sessionStrengths: '整体亮点',
  sessionWeaknesses: '整体不足',
  studyPlanSection: '复习计划',
  priorityCards: '优先复习卡片',
  nextStudyPlan: '下一步计划',
  unreviewedCardIds: '未复盘卡片',
} as const;

const REPLAY_REVIEW_DISPLAY_LABELS = createI18nTextProxy(
  'interview',
  'replayReview.display',
  REPLAY_REVIEW_DISPLAY_LABELS_FALLBACK
);

/** 单卡复盘展示输入；来自 card.metadata.review 的可展示字段。 */
export type ReplayCardReviewDisplayInput = {
  /** 单卡复盘状态；只有 ready/stale 通常会进入结构化展示。 */
  status?: 'idle' | 'generating' | 'ready' | 'stale' | 'error';
  /** 面试官问题意图；说明该题主要考察什么。 */
  intent?: string;
  /** 该题期望候选人展示的能力点。 */
  expectedCapabilities?: string[];
  /** 抽卡复习时应重点关注的内容。 */
  reviewFocus?: string;
  /** 复习优先级。 */
  priority?: 'high' | 'medium' | 'low';
  /** 候选人回答评价；缺失表示没有实际回答或不能评价表现。 */
  candidateAssessment?: ReplayCardAssessmentDisplayInput;
};

/** 单卡候选人回答评价展示输入。 */
export type ReplayCardAssessmentDisplayInput = {
  /** 回答正确性分档。 */
  correctness: 'correct' | 'partial' | 'incorrect' | 'unknown';
  /** 回答中的优点。 */
  strengths: string[];
  /** 回答中的不足。 */
  weaknesses: string[];
  /** 参考答案与实际回答之间的差距说明。 */
  gapAnalysis: string;
  /** 可执行的改进建议。 */
  improvementAdvice: string[];
  /** 0 到 100 的可选评分。 */
  score?: number;
};

/** 整场复盘中的优先卡片展示输入。 */
export type ReplaySessionPriorityCardDisplayInput = {
  /** 需要优先回看的卡片 ID。 */
  cardId: string;
  /** 该卡片进入优先复习列表的原因。 */
  reason: string;
  /** 针对该卡片的复习重点。 */
  reviewFocus: string;
  /** 该卡片在整场复盘中的优先级。 */
  priority: 'high' | 'medium' | 'low';
};

/** 整场复盘展示输入；来自 session.metadata.review.result。 */
export type ReplaySessionReviewDisplayInput = {
  /** 整场复盘的总体结论。 */
  overallSummary: string;
  /** 本轮面试涉及或暴露的能力主题。 */
  capabilityThemes: unknown[];
  /** 有实际回答文本时聚合出的整体亮点。 */
  strengths: string[];
  /** 有实际回答文本时聚合出的整体不足。 */
  weaknesses: string[];
  /** 需要优先复习的卡片列表。 */
  priorityCards: ReplaySessionPriorityCardDisplayInput[];
  /** 后续学习计划。 */
  nextStudyPlan: unknown[];
  /** 尚未完成单卡复盘的卡片 ID。 */
  unreviewedCardIds?: string[];
};

const hasText = (value: string | undefined): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const hasItems = (value: string[] | undefined): value is string[] =>
  Array.isArray(value) && value.length > 0;

const isObjectArray = (value: unknown[]): value is Record<string, unknown>[] =>
  value.every(
    item => typeof item === 'object' && item !== null && !Array.isArray(item)
  );

/** 将混合结构化值转换为可读文本，避免展示层隐式输出 [object Object]。 */
const formatStructuredValue = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(formatStructuredValue).filter(Boolean).join('、');
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([name, nested]) => `${name}: ${formatStructuredValue(nested)}`)
      .join(' / ');
  }
  return '';
};

/**
 * 将同一字段的纯文本或对象数组转换为共享 DisplayModel 字段。
 * @param key DisplayModel 字段唯一键。
 * @param label 字段显示标题。
 * @param value 模型返回的原始数组值。
 * @param stringKind 纯文本数组对应的通用展示形式。
 */
const structuredField = (
  key: string,
  label: string,
  value: unknown[],
  stringKind: 'chips' | 'list'
): DisplayField | undefined => {
  if (value.length === 0) return undefined;
  if (value.every(item => typeof item === 'string')) {
    return stringKind === 'chips'
      ? chipField(key, label, value, 'skill')
      : listField(key, label, value);
  }
  if (isObjectArray(value)) {
    return {
      key,
      label,
      kind: 'table',
      value,
      columns: Object.keys(value[0] ?? {}).map(column => ({
        key: column,
        header: column,
      })),
    };
  }
  const readableItems = value.map(formatStructuredValue).filter(Boolean);
  if (readableItems.length === 0) return undefined;
  return {
    key,
    label,
    kind: 'list',
    value: readableItems,
    collapsibleThreshold: 3,
  };
};

const textField = (
  key: string,
  label: string,
  value: string,
  textVariant: 'body' | 'subtitle' = 'body'
): DisplayField => ({
  key,
  label,
  kind: 'text',
  value,
  textVariant,
});

const chipField = (
  key: string,
  label: string,
  value: string[],
  colorScheme: 'skill' | 'status' = 'skill'
): DisplayField => ({
  key,
  label,
  kind: 'chips',
  value,
  colorScheme,
});

const listField = (
  key: string,
  label: string,
  value: string[]
): DisplayField => ({
  key,
  label,
  kind: 'list',
  value,
  collapsibleThreshold: 3,
});

const pushSection = (
  sections: DisplaySection[],
  section: DisplaySection
): void => {
  if (section.fields.length === 0) {
    return;
  }
  sections.push(section);
};

/**
 * Converts a single replay card review into shared structured display sections.
 */
export const mapReplayCardReviewToDisplayModel = (
  review: ReplayCardReviewDisplayInput
): DisplayModel => {
  const sections: DisplaySection[] = [];
  const reviewFields: DisplayField[] = [];

  if (hasText(review.intent)) {
    reviewFields.push(
      textField(
        'intent',
        REPLAY_REVIEW_DISPLAY_LABELS.intent,
        review.intent,
        'subtitle'
      )
    );
  }
  if (hasItems(review.expectedCapabilities)) {
    reviewFields.push(
      chipField(
        'expectedCapabilities',
        REPLAY_REVIEW_DISPLAY_LABELS.expectedCapabilities,
        review.expectedCapabilities,
        'skill'
      )
    );
  }
  if (hasText(review.reviewFocus)) {
    reviewFields.push(
      textField(
        'reviewFocus',
        REPLAY_REVIEW_DISPLAY_LABELS.reviewFocus,
        review.reviewFocus
      )
    );
  }
  if (review.priority) {
    reviewFields.push(
      chipField(
        'priority',
        REPLAY_REVIEW_DISPLAY_LABELS.priority,
        [review.priority],
        'status'
      )
    );
  }

  pushSection(sections, {
    key: 'review',
    title: REPLAY_REVIEW_DISPLAY_LABELS.cardSection,
    fields: reviewFields,
  });

  const assessment = review.candidateAssessment;
  if (assessment) {
    const assessmentFields: DisplayField[] = [
      chipField(
        'correctness',
        REPLAY_REVIEW_DISPLAY_LABELS.correctness,
        [assessment.correctness],
        'status'
      ),
    ];
    if (hasItems(assessment.strengths)) {
      assessmentFields.push(
        listField(
          'strengths',
          REPLAY_REVIEW_DISPLAY_LABELS.strengths,
          assessment.strengths
        )
      );
    }
    if (hasItems(assessment.weaknesses)) {
      assessmentFields.push(
        listField(
          'weaknesses',
          REPLAY_REVIEW_DISPLAY_LABELS.weaknesses,
          assessment.weaknesses
        )
      );
    }
    if (hasText(assessment.gapAnalysis)) {
      assessmentFields.push(
        textField(
          'gapAnalysis',
          REPLAY_REVIEW_DISPLAY_LABELS.gapAnalysis,
          assessment.gapAnalysis
        )
      );
    }
    pushSection(sections, {
      key: 'assessment',
      title: REPLAY_REVIEW_DISPLAY_LABELS.assessmentSection,
      fields: assessmentFields,
    });

    if (hasItems(assessment.improvementAdvice)) {
      pushSection(sections, {
        key: 'nextSteps',
        title: REPLAY_REVIEW_DISPLAY_LABELS.nextStepsSection,
        fields: [
          listField(
            'improvementAdvice',
            REPLAY_REVIEW_DISPLAY_LABELS.improvementAdvice,
            assessment.improvementAdvice
          ),
        ],
      });
    }
  }

  return {
    theme: 'neutral',
    sections,
  };
};

const formatPriorityCard = (
  card: ReplaySessionPriorityCardDisplayInput
): string =>
  `${card.cardId}：${[card.reason, card.reviewFocus, card.priority]
    .filter(Boolean)
    .join(' / ')}`;

/**
 * Converts a full-session replay review into shared structured display sections.
 */
export const mapReplaySessionReviewToDisplayModel = (
  review: ReplaySessionReviewDisplayInput
): DisplayModel => {
  const sections: DisplaySection[] = [];

  if (hasText(review.overallSummary)) {
    pushSection(sections, {
      key: 'summary',
      title: REPLAY_REVIEW_DISPLAY_LABELS.summarySection,
      fields: [
        textField(
          'overallSummary',
          REPLAY_REVIEW_DISPLAY_LABELS.overallSummary,
          review.overallSummary,
          'subtitle'
        ),
      ],
    });
  }

  const capabilityField = structuredField(
    'capabilityThemes',
    REPLAY_REVIEW_DISPLAY_LABELS.capabilityThemes,
    review.capabilityThemes,
    'chips'
  );
  if (capabilityField) {
    pushSection(sections, {
      key: 'capabilities',
      title: REPLAY_REVIEW_DISPLAY_LABELS.capabilitiesSection,
      fields: [capabilityField],
    });
  }

  const assessmentFields: DisplayField[] = [];
  if (hasItems(review.strengths)) {
    assessmentFields.push(
      listField(
        'strengths',
        REPLAY_REVIEW_DISPLAY_LABELS.sessionStrengths,
        review.strengths
      )
    );
  }
  if (hasItems(review.weaknesses)) {
    assessmentFields.push(
      listField(
        'weaknesses',
        REPLAY_REVIEW_DISPLAY_LABELS.sessionWeaknesses,
        review.weaknesses
      )
    );
  }
  pushSection(sections, {
    key: 'assessment',
    title: REPLAY_REVIEW_DISPLAY_LABELS.sessionAssessmentSection,
    fields: assessmentFields,
  });

  const nextStepFields: DisplayField[] = [];
  if (review.priorityCards.length > 0) {
    nextStepFields.push(
      listField(
        'priorityCards',
        REPLAY_REVIEW_DISPLAY_LABELS.priorityCards,
        review.priorityCards.map(formatPriorityCard)
      )
    );
  }
  const studyPlanField = structuredField(
    'nextStudyPlan',
    REPLAY_REVIEW_DISPLAY_LABELS.nextStudyPlan,
    review.nextStudyPlan,
    'list'
  );
  if (studyPlanField) {
    nextStepFields.push(studyPlanField);
  }
  if (hasItems(review.unreviewedCardIds)) {
    nextStepFields.push(
      listField(
        'unreviewedCardIds',
        REPLAY_REVIEW_DISPLAY_LABELS.unreviewedCardIds,
        review.unreviewedCardIds
      )
    );
  }
  pushSection(sections, {
    key: 'nextSteps',
    title: REPLAY_REVIEW_DISPLAY_LABELS.studyPlanSection,
    fields: nextStepFields,
  });

  return {
    theme: 'neutral',
    sections,
  };
};
