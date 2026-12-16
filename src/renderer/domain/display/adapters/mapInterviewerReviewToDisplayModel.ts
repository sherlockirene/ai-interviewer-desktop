// Maps interviewer review content into the shared DisplayModel contract.

import { createI18nTextProxy } from 'i18n/proxyText';
import type {
  InterviewerAssessmentResult,
  InterviewerCapabilityScore,
  InterviewerSessionReviewResult,
  NextQuestionDraft,
} from 'renderer/application/domain/replay/interviewerReview/types';
import type {
  DisplayField,
  DisplayModel,
  DisplaySection,
} from '../DisplayModel';
export {
  type InterviewerCardAssessmentInsightModel,
  mapInterviewerAssessmentToInsight,
} from './interviewerCardInsightAdapter';

const INTERVIEWER_REVIEW_DISPLAY_LABELS_FALLBACK = {
  assessmentSummarySection: '单题评分',
  summary: '单题结论',
  assessmentSection: '回答评价',
  correctness: '回答质量',
  score: '评分',
  suggestedDecision: 'AI 建议',
  strengths: '优点',
  weaknesses: '不足',
  gapAnalysis: '差距分析',
  capabilitiesSection: '能力维度',
  capabilityScores: '能力评分',
  nextStepsSection: '追问建议',
  followUpAdvice: '建议追问',
  riskFlags: '风险标记',
  nextQuestionSection: '下一题草稿',
  questionText: '建议下一题',
  rationale: '推荐原因',
  referenceAnswerSection: '参考答案',
  referenceSummary: '参考答案摘要',
  referenceKeyPoints: '参考答案要点',
  referenceExplanation: '参考答案说明',
  sessionSummarySection: '整轮评价',
  overallSummary: '总体结论',
  hiringRecommendation: '录用建议',
  hiringRecommendationDetail: '建议说明',
  dimensionsSection: '维度评价',
  dimensionSummary: '维度评分',
  sessionAssessmentSection: '综合表现',
  nextRoundSection: '后续考察',
  nextRoundAdvice: '下一轮建议',
} as const;

const INTERVIEWER_REVIEW_DISPLAY_LABELS = createI18nTextProxy(
  'interview',
  'interviewerReview.display',
  INTERVIEWER_REVIEW_DISPLAY_LABELS_FALLBACK
);

/** 面试官评价展示输入，来自 card.metadata.interviewerAssessment.result。 */
export type InterviewerAssessmentDisplayInput = InterviewerAssessmentResult;

/** 面试官下一题草稿展示输入，来自 card.metadata.nextQuestionDraft。 */
export type InterviewerNextQuestionDraftDisplayInput = NextQuestionDraft;

/** 面试官整轮评价展示输入，来自 session.metadata.interviewerReview.result。 */
export type InterviewerSessionReviewDisplayInput =
  InterviewerSessionReviewResult;

const hasText = (value: string | undefined): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const hasItems = (value: string[] | undefined): value is string[] =>
  Array.isArray(value) && value.length > 0;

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
  value: string[]
): DisplayField => ({
  key,
  label,
  kind: 'chips',
  value,
  colorScheme: 'status',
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

const formatCapabilityScore = (score: InterviewerCapabilityScore): string =>
  `${score.name}：${score.score} / ${score.evidence}`;

/**
 * Converts one interviewer-mode candidate assessment into display sections.
 */
export const mapInterviewerAssessmentToDisplayModel = (
  assessment: InterviewerAssessmentDisplayInput
): DisplayModel => {
  const sections: DisplaySection[] = [];

  if (hasText(assessment.summary)) {
    pushSection(sections, {
      key: 'summary',
      title: INTERVIEWER_REVIEW_DISPLAY_LABELS.assessmentSummarySection,
      fields: [
        textField(
          'summary',
          INTERVIEWER_REVIEW_DISPLAY_LABELS.summary,
          assessment.summary,
          'subtitle'
        ),
      ],
    });
  }

  const assessmentFields: DisplayField[] = [
    chipField('correctness', INTERVIEWER_REVIEW_DISPLAY_LABELS.correctness, [
      assessment.correctness,
    ]),
  ];
  if (typeof assessment.score === 'number') {
    assessmentFields.push(
      chipField('score', INTERVIEWER_REVIEW_DISPLAY_LABELS.score, [
        String(assessment.score),
      ])
    );
  }
  assessmentFields.push(
    chipField(
      'suggestedDecision',
      INTERVIEWER_REVIEW_DISPLAY_LABELS.suggestedDecision,
      [assessment.suggestedDecision]
    )
  );
  if (hasItems(assessment.strengths)) {
    assessmentFields.push(
      listField(
        'strengths',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.strengths,
        assessment.strengths
      )
    );
  }
  if (hasItems(assessment.weaknesses)) {
    assessmentFields.push(
      listField(
        'weaknesses',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.weaknesses,
        assessment.weaknesses
      )
    );
  }
  if (hasText(assessment.gapAnalysis)) {
    assessmentFields.push(
      textField(
        'gapAnalysis',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.gapAnalysis,
        assessment.gapAnalysis
      )
    );
  }
  pushSection(sections, {
    key: 'assessment',
    title: INTERVIEWER_REVIEW_DISPLAY_LABELS.assessmentSection,
    fields: assessmentFields,
  });

  if (assessment.capabilityScores.length > 0) {
    pushSection(sections, {
      key: 'capabilities',
      title: INTERVIEWER_REVIEW_DISPLAY_LABELS.capabilitiesSection,
      fields: [
        listField(
          'capabilityScores',
          INTERVIEWER_REVIEW_DISPLAY_LABELS.capabilityScores,
          assessment.capabilityScores.map(formatCapabilityScore)
        ),
      ],
    });
  }

  const nextStepFields: DisplayField[] = [];
  if (hasItems(assessment.followUpAdvice)) {
    nextStepFields.push(
      listField(
        'followUpAdvice',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.followUpAdvice,
        assessment.followUpAdvice
      )
    );
  }
  if (hasItems(assessment.riskFlags)) {
    nextStepFields.push(
      listField(
        'riskFlags',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.riskFlags,
        assessment.riskFlags
      )
    );
  }
  pushSection(sections, {
    key: 'nextSteps',
    title: INTERVIEWER_REVIEW_DISPLAY_LABELS.nextStepsSection,
    fields: nextStepFields,
  });

  return {
    theme: 'neutral',
    sections,
  };
};

/**
 * Converts an interviewer-mode next question draft into display sections.
 */
export const mapInterviewerNextQuestionDraftToDisplayModel = (
  draft: InterviewerNextQuestionDraftDisplayInput
): DisplayModel => {
  const sections: DisplaySection[] = [];
  const questionFields: DisplayField[] = [];
  if (hasText(draft.questionText)) {
    questionFields.push(
      textField(
        'questionText',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.questionText,
        draft.questionText,
        'subtitle'
      )
    );
  }
  if (hasText(draft.rationale)) {
    questionFields.push(
      textField(
        'rationale',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.rationale,
        draft.rationale
      )
    );
  }
  pushSection(sections, {
    key: 'question',
    title: INTERVIEWER_REVIEW_DISPLAY_LABELS.nextQuestionSection,
    fields: questionFields,
  });

  const answer = draft.referenceAnswer;
  if (answer) {
    const answerFields: DisplayField[] = [];
    if (hasText(answer.summary)) {
      answerFields.push(
        textField(
          'summary',
          INTERVIEWER_REVIEW_DISPLAY_LABELS.referenceSummary,
          answer.summary,
          'subtitle'
        )
      );
    }
    if (hasItems(answer.keyPoints)) {
      answerFields.push(
        listField(
          'keyPoints',
          INTERVIEWER_REVIEW_DISPLAY_LABELS.referenceKeyPoints,
          answer.keyPoints
        )
      );
    }
    if (hasText(answer.explanation)) {
      answerFields.push(
        textField(
          'explanation',
          INTERVIEWER_REVIEW_DISPLAY_LABELS.referenceExplanation,
          answer.explanation
        )
      );
    }
    pushSection(sections, {
      key: 'referenceAnswer',
      title: INTERVIEWER_REVIEW_DISPLAY_LABELS.referenceAnswerSection,
      fields: answerFields,
    });
  }

  return {
    theme: 'neutral',
    sections,
  };
};

/**
 * Converts interviewer-mode session review into display sections.
 */
export const mapInterviewerSessionReviewToDisplayModel = (
  review: InterviewerSessionReviewDisplayInput
): DisplayModel => {
  const sections: DisplaySection[] = [];

  const summaryFields: DisplayField[] = [];
  if (hasText(review.overallSummary)) {
    summaryFields.push(
      textField(
        'overallSummary',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.overallSummary,
        review.overallSummary,
        'subtitle'
      )
    );
  }
  summaryFields.push(
    chipField(
      'hiringRecommendation',
      INTERVIEWER_REVIEW_DISPLAY_LABELS.hiringRecommendation,
      [review.hiringRecommendation]
    )
  );
  if (hasText(review.hiringRecommendationDetail)) {
    summaryFields.push(
      textField(
        'hiringRecommendationDetail',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.hiringRecommendationDetail,
        review.hiringRecommendationDetail
      )
    );
  }
  pushSection(sections, {
    key: 'summary',
    title: INTERVIEWER_REVIEW_DISPLAY_LABELS.sessionSummarySection,
    fields: summaryFields,
  });

  if (review.dimensionSummary.length > 0) {
    pushSection(sections, {
      key: 'dimensions',
      title: INTERVIEWER_REVIEW_DISPLAY_LABELS.dimensionsSection,
      fields: [
        listField(
          'dimensionSummary',
          INTERVIEWER_REVIEW_DISPLAY_LABELS.dimensionSummary,
          review.dimensionSummary.map(formatCapabilityScore)
        ),
      ],
    });
  }

  const assessmentFields: DisplayField[] = [];
  if (hasItems(review.strengths)) {
    assessmentFields.push(
      listField(
        'strengths',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.strengths,
        review.strengths
      )
    );
  }
  if (hasItems(review.weaknesses)) {
    assessmentFields.push(
      listField(
        'weaknesses',
        INTERVIEWER_REVIEW_DISPLAY_LABELS.weaknesses,
        review.weaknesses
      )
    );
  }
  pushSection(sections, {
    key: 'assessment',
    title: INTERVIEWER_REVIEW_DISPLAY_LABELS.sessionAssessmentSection,
    fields: assessmentFields,
  });

  if (hasItems(review.nextRoundAdvice)) {
    pushSection(sections, {
      key: 'nextRound',
      title: INTERVIEWER_REVIEW_DISPLAY_LABELS.nextRoundSection,
      fields: [
        listField(
          'nextRoundAdvice',
          INTERVIEWER_REVIEW_DISPLAY_LABELS.nextRoundAdvice,
          review.nextRoundAdvice
        ),
      ],
    });
  }

  return {
    theme: 'neutral',
    sections,
  };
};
