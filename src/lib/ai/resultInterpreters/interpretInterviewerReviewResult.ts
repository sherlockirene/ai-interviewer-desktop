// 面试官评价结果解析器，用于校验 AI 原始 JSON 输出。

import type {
  InterviewerAssessmentDimensionDetail,
  InterviewerAssessmentResult,
  InterviewerCapabilityScore,
  InterviewerCompetencySignal,
  InterviewerSessionReviewResult,
  NextQuestionReferenceAnswer,
} from 'renderer/application/domain/replay/interviewerReview/types';
import type {
  InterviewerNextRoundPlanItem,
  InterviewerSessionNarrative,
} from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';
import type { AiStructuredOutputConfig } from '../structuredOutput/parseAiStructuredOutput';
import type { AiProviderTransportResult } from '../types';
import {
  mergeInterviewerReviewTextItems,
  readInterviewerSessionNestedSections,
} from './interviewerSessionReviewNormalizer';
import {
  isRecord,
  parseJsonObject,
  readEnumWithAliases,
  readFlexibleCapabilityScoreValue,
  readFlexibleScore,
  readFlexibleString,
  readOptionalFlexibleStringArray,
  readOptionalString,
  readRecord,
  readString,
} from './resultInterpreterParsing';

/**
 * File Size and Split Recommendation
 * 本文件同时处理首题、单题评分、下一题和整轮新旧契约，已超过 500 行。后续
 * 应按任务拆为专用解释器并由本文件重导出；本次只扩展整轮 v2 的风险状态，
 * 不改变共享解析与恢复入口。
 */

/** 面试官评价解析器只依赖统一 Provider transport 的原始文本。 */
export type InterviewerReviewProviderResult = AiProviderTransportResult;

/** 单题评分和下一题建议的组合结果。 */
export type CandidateAssessmentAiResult = {
  /** 当前卡片的候选人回答评分。 */
  assessment: InterviewerAssessmentResult;
  /** 建议的下一题草稿内容。 */
  nextQuestion: {
    /** 下一题题目文本。 */
    questionText: string;
    /** 下一题参考答案。 */
    referenceAnswer: NextQuestionReferenceAnswer;
    /** 推荐该题的原因。 */
    rationale: string;
    /** 下一张卡片用于评分的可观察重点。 */
    evaluationFocus?: string[];
    /** 下一张卡片的稳定难度。 */
    difficulty?: 'basic' | 'intermediate' | 'advanced';
  };
};

/** 独立换题任务的最小有效输出；不得携带或覆盖当前题评分。 */
export type NextQuestionSuggestionAiResult =
  CandidateAssessmentAiResult['nextQuestion'];

const ASSESSMENT_ERROR = 'invalid_interviewer_assessment';
const NEXT_QUESTION_SUGGESTION_ERROR = 'invalid_next_question_suggestion';
const SESSION_ERROR = 'invalid_interviewer_session_review';
const INTERVIEWER_SESSION_DEFAULT_SUMMARY = '暂无整轮评价总结';
const INTERVIEWER_DIMENSION_IDS = [
  'relevance',
  'reliability',
  'coverage',
  'substantiation',
  'clarity',
] as const;

/** 面试官单题评分结构化输出配置，顶层对象缺失时交由解释器判断最低可用性。 */
export const INTERVIEWER_ASSESSMENT_STRUCTURED_OUTPUT_CONFIG: AiStructuredOutputConfig =
  {
    duplicateKeys: {
      invalidateRootFields: ['assessment', 'nextQuestion'],
    },
    validation: {
      rules: {
        assessment: {
          type: 'object',
          required: true,
          default: {},
        },
        nextQuestion: {
          type: 'object',
          required: false,
          default: {},
        },
      },
      strictMode: false,
    },
  };

/** 独立换题结构化输出配置，只接收下一题必需字段。 */
export const NEXT_QUESTION_SUGGESTION_STRUCTURED_OUTPUT_CONFIG: AiStructuredOutputConfig =
  {
    duplicateKeys: {
      invalidateRootFields: [
        'questionText',
        'referenceAnswer',
        'rationale',
        'evaluationFocus',
        'difficulty',
      ],
    },
    validation: {
      rules: {
        questionText: { type: 'string', required: true, default: '' },
        referenceAnswer: { type: 'object', required: true, default: {} },
        rationale: { type: 'string', required: true, default: '' },
        evaluationFocus: {
          type: 'stringArray',
          required: true,
          default: [],
        },
        difficulty: {
          type: 'string',
          required: true,
          default: 'intermediate',
        },
      },
      strictMode: false,
    },
  };

/** 面试官整轮评价结构化输出配置，用于部分字段缺失时保留可用结果。 */
export const INTERVIEWER_SESSION_REVIEW_STRUCTURED_OUTPUT_CONFIG: AiStructuredOutputConfig =
  {
    validation: {
      rules: {
        overallSummary: {
          type: 'string',
          required: true,
          default: INTERVIEWER_SESSION_DEFAULT_SUMMARY,
        },
        dimensionSummary: {
          type: 'object',
          required: true,
          default: {},
        },
        strengths: {
          type: 'stringArray',
          required: true,
          default: [],
        },
        weaknesses: {
          type: 'stringArray',
          required: true,
          default: [],
        },
        hiringRecommendation: {
          type: 'string',
          required: true,
          default: 'unknown',
        },
        nextRoundAdvice: {
          type: 'stringArray',
          required: true,
          default: [],
        },
      },
      strictMode: false,
    },
  };

/** 面试官整轮 v2 结构化输出配置，允许弱模型按区块部分返回。 */
export const INTERVIEWER_SESSION_REVIEW_V2_STRUCTURED_OUTPUT_CONFIG: AiStructuredOutputConfig =
  {
    validation: {
      rules: {
        overallSummary: {
          type: 'string',
          required: true,
          default: INTERVIEWER_SESSION_DEFAULT_SUMMARY,
        },
        competencyThemes: {
          type: 'objectArray',
          required: false,
          default: [],
        },
        riskStatus: { type: 'string', required: false, default: '' },
        riskThemes: { type: 'objectArray', required: false, default: [] },
        recommendation: { type: 'object', required: false, default: {} },
        nextRoundPlan: { type: 'objectArray', required: false, default: [] },
      },
      strictMode: false,
    },
  };

const isLikelyCandidateAssessmentPayload = (
  payload: Record<string, unknown>
): boolean => isRecord(payload.assessment) || isRecord(payload.nextQuestion);

const hasInterviewerSessionSignal = (
  payload: Record<string, unknown>,
  dimensionSummary: InterviewerCapabilityScore[]
): boolean =>
  readOptionalString(payload, 'overallSummary').trim() !==
    INTERVIEWER_SESSION_DEFAULT_SUMMARY ||
  dimensionSummary.length > 0 ||
  readOptionalFlexibleStringArray(payload, 'strengths').length > 0 ||
  readOptionalFlexibleStringArray(payload, 'weaknesses').length > 0 ||
  readOptionalString(payload, 'hiringRecommendation').trim() !== 'unknown' ||
  readOptionalFlexibleStringArray(payload, 'nextRoundAdvice').length > 0;

const parseJson = (
  result: InterviewerReviewProviderResult | Record<string, unknown>,
  errorCode: string,
  config: AiStructuredOutputConfig
): Record<string, unknown> => {
  if (isRecord(result) && !('rawText' in result)) {
    return result;
  }
  const rawText = typeof result.rawText === 'string' ? result.rawText : '';
  return parseJsonObject(rawText, errorCode, config);
};

const readCorrectness = (
  source: Record<string, unknown>,
  errorCode: string
): InterviewerAssessmentResult['correctness'] => {
  return readEnumWithAliases(
    source,
    'correctness',
    ['excellent', 'good', 'partial', 'poor', 'unknown'],
    {
      完全正确: 'excellent',
      优秀: 'excellent',
      正确: 'good',
      基本正确: 'good',
      部分正确: 'partial',
      不完整: 'partial',
      较差: 'poor',
      错误: 'poor',
      无法判断: 'unknown',
      未知: 'unknown',
    },
    errorCode
  );
};

const readDecision = (
  source: Record<string, unknown>,
  errorCode: string
): InterviewerAssessmentResult['suggestedDecision'] => {
  try {
    return readEnumWithAliases(
      source,
      'suggestedDecision',
      ['pass', 'follow_up', 'change_topic', 'risk'],
      {
        通过: 'pass',
        继续追问: 'follow_up',
        追问: 'follow_up',
        换题: 'change_topic',
        更换主题: 'change_topic',
        风险: 'risk',
        不通过: 'risk',
      },
      errorCode
    );
  } catch {
    // 模型有时会输出一句中文建议，领域层只负责把语义映射为内部枚举。
  }
  const rawValue = source.suggestedDecision;
  const rawText =
    typeof rawValue === 'string'
      ? rawValue
      : Array.isArray(rawValue) && typeof rawValue[0] === 'string'
        ? rawValue[0]
        : '';
  if (rawText.includes('继续') || rawText.includes('追问')) {
    return 'follow_up';
  }
  if (rawText.includes('换题') || rawText.includes('更换')) {
    return 'change_topic';
  }
  if (rawText.includes('风险') || rawText.includes('不通过')) {
    return 'risk';
  }
  if (rawText.includes('通过')) {
    return 'pass';
  }
  if (rawText.includes('观察') || rawText.includes('进一步')) {
    return 'follow_up';
  }
  return 'follow_up';
};

const readHiringRecommendation = (
  source: Record<string, unknown>,
  errorCode: string
): InterviewerSessionReviewResult['hiringRecommendation'] => {
  return readEnumWithAliases(
    source,
    'hiringRecommendation',
    ['strong_yes', 'yes', 'mixed', 'no', 'unknown'],
    {
      强烈推荐: 'strong_yes',
      强烈通过: 'strong_yes',
      推荐: 'yes',
      通过: 'yes',
      录用: 'yes',
      谨慎: 'mixed',
      待定: 'mixed',
      一般: 'mixed',
      保留: 'mixed',
      有条件: 'mixed',
      混合: 'mixed',
      需要进一步考察: 'mixed',
      待进一步考察: 'mixed',
      继续观察: 'mixed',
      观察: 'mixed',
      不推荐: 'no',
      不通过: 'no',
      拒绝: 'no',
      无法判断: 'unknown',
      未知: 'unknown',
    },
    errorCode
  );
};

const readCapabilityScores = (
  source: Record<string, unknown>,
  key: string,
  errorCode: string
): InterviewerCapabilityScore[] => {
  const value = source[key];
  if (Array.isArray(value)) {
    return value.flatMap(item => {
      if (!isRecord(item)) return [];
      const name = readOptionalString(item, 'name').trim();
      if (!name) {
        return [];
      }
      let score: ReturnType<typeof readFlexibleCapabilityScoreValue>;
      try {
        score = readFlexibleCapabilityScoreValue(item, 'score', errorCode);
      } catch {
        // 单个维度损坏时保留同一份整轮评价中的其他有效字段。
        return [];
      }
      return [
        {
          name,
          score: score.score,
          evidence:
            readOptionalString(item, 'evidence') ||
            `${name}: ${score.evidenceText}`,
        },
      ];
    });
  }
  if (isRecord(value)) {
    return Object.entries(value).map(([name, scoreValue]) => {
      const scoreRecord = { score: scoreValue };
      let score: ReturnType<typeof readFlexibleCapabilityScoreValue>;
      try {
        score = readFlexibleCapabilityScoreValue(
          scoreRecord,
          'score',
          errorCode
        );
      } catch {
        if (typeof scoreValue !== 'string' || !scoreValue.trim()) {
          throw new Error(errorCode);
        }
        score = { score: 50, evidenceText: scoreValue.trim() };
      }
      return {
        name,
        score: score.score,
        evidence: `${name}: ${score.evidenceText}`,
      };
    });
  }
  return [];
};

const readOptionalCorrectness = (
  source: Record<string, unknown>
): InterviewerAssessmentResult['correctness'] => {
  try {
    return readCorrectness(source, ASSESSMENT_ERROR);
  } catch {
    return 'unknown';
  }
};

const readOptionalScore = (
  source: Record<string, unknown>
): number | undefined => {
  try {
    return readFlexibleScore(source, 'score', ASSESSMENT_ERROR);
  } catch {
    return undefined;
  }
};

const readOptionalHiringRecommendation = (
  source: Record<string, unknown>
): InterviewerSessionReviewResult['hiringRecommendation'] => {
  try {
    return readHiringRecommendation(source, SESSION_ERROR);
  } catch {
    return 'unknown';
  }
};

const readReferenceAnswer = (
  source: Record<string, unknown> | string,
  errorCode: string
): NextQuestionReferenceAnswer => {
  if (typeof source === 'string') {
    return {
      summary: source,
      keyPoints: [],
      explanation: source,
    };
  }
  return {
    summary: readOptionalString(source, 'summary'),
    keyPoints: isRecord(source)
      ? readOptionalFlexibleStringArray(source, 'keyPoints')
      : [],
    explanation: readOptionalString(source, 'explanation'),
  };
};

const readFlexibleStringOrDefault = (
  source: Record<string, unknown>,
  key: string
): string => {
  try {
    return readFlexibleString(source, key, ASSESSMENT_ERROR);
  } catch {
    return '';
  }
};

const readInterviewerDimensionDetail = (
  source: Record<string, unknown>
): Partial<InterviewerAssessmentDimensionDetail> => {
  const detail: Partial<InterviewerAssessmentDimensionDetail> = {};
  for (const key of [
    'positiveObservation',
    'concern',
    'followUpProbe',
    'scoreRationale',
  ] as const) {
    const value = readOptionalString(source, key).trim();
    if (value) detail[key] = value;
  }
  return detail;
};

/** 读取固定五维的部分结果；损坏或缺失维度保持缺失，不补零。 */
const readInterviewerDimensions = (
  source: Record<string, unknown>
): NonNullable<InterviewerAssessmentResult['dimensions']> => {
  const dimensions: NonNullable<InterviewerAssessmentResult['dimensions']> = {};
  const rawDimensions = isRecord(source.dimensions) ? source.dimensions : {};
  for (const id of INTERVIEWER_DIMENSION_IDS) {
    const rawDimension = rawDimensions[id];
    if (!isRecord(rawDimension)) continue;
    const rawScore = readOptionalScore(rawDimension);
    const score =
      rawScore === undefined ? undefined : Math.round(rawScore / 5) * 5;
    const evidence = readOptionalString(rawDimension, 'evidence').trim();
    const detail = isRecord(rawDimension.detail)
      ? readInterviewerDimensionDetail(rawDimension.detail)
      : {};
    if (score === undefined && !evidence && Object.keys(detail).length === 0) {
      continue;
    }
    dimensions[id] = {
      ...(score === undefined ? {} : { score }),
      ...(evidence ? { evidence } : {}),
      ...(Object.keys(detail).length > 0 ? { detail } : {}),
    };
  }
  return dimensions;
};

const readCompetencySignals = (
  source: Record<string, unknown>
): InterviewerCompetencySignal[] => {
  if (!Array.isArray(source.competencySignals)) return [];
  return source.competencySignals.flatMap(item => {
    if (!isRecord(item)) return [];
    const competency = readOptionalString(item, 'competency').trim();
    const evidence = readOptionalString(item, 'evidence').trim();
    const signal = readOptionalString(item, 'signal').trim();
    if (
      !competency ||
      !evidence ||
      !['positive', 'mixed', 'negative', 'insufficient'].includes(signal)
    ) {
      return [];
    }
    return [
      {
        competency,
        signal: signal as InterviewerCompetencySignal['signal'],
        evidence,
      },
    ];
  });
};

/** 校验独立换题输出，避免把不完整草稿写入卡片 metadata。 */
export const interpretNextQuestionSuggestionResult = (
  /** 已被公共结构化层解析的模型结果。 */
  result: InterviewerReviewProviderResult | Record<string, unknown>
): NextQuestionSuggestionAiResult => {
  const parsed = parseJson(
    result,
    NEXT_QUESTION_SUGGESTION_ERROR,
    NEXT_QUESTION_SUGGESTION_STRUCTURED_OUTPUT_CONFIG
  );
  const questionText = readOptionalString(parsed, 'questionText');
  const referenceAnswer = readReferenceAnswer(
    isRecord(parsed.referenceAnswer)
      ? readRecord(parsed, 'referenceAnswer', NEXT_QUESTION_SUGGESTION_ERROR)
      : readOptionalString(parsed, 'referenceAnswer'),
    NEXT_QUESTION_SUGGESTION_ERROR
  );
  const rationale = readOptionalString(parsed, 'rationale');
  const evaluationFocus = readOptionalFlexibleStringArray(
    parsed,
    'evaluationFocus'
  );
  const difficulty = readOptionalString(parsed, 'difficulty');
  if (
    !questionText ||
    !referenceAnswer.summary ||
    referenceAnswer.keyPoints.length === 0 ||
    !referenceAnswer.explanation ||
    evaluationFocus.length === 0 ||
    !['basic', 'intermediate', 'advanced'].includes(difficulty)
  ) {
    throw new Error(NEXT_QUESTION_SUGGESTION_ERROR);
  }
  return {
    questionText,
    referenceAnswer,
    rationale,
    evaluationFocus,
    difficulty: difficulty as 'basic' | 'intermediate' | 'advanced',
  };
};

const readAssessment = (
  source: Record<string, unknown>,
  errorCode: string
): InterviewerAssessmentResult => {
  const dimensions = readInterviewerDimensions(source);
  const competencySignals = readCompetencySignals(source);
  const decisionRationale = readOptionalString(
    source,
    'decisionRationale'
  ).trim();
  return {
    ...(Object.keys(dimensions).length > 0 ? { dimensions } : {}),
    correctness: readOptionalCorrectness(source),
    ...(readOptionalScore(source) !== undefined
      ? { score: readOptionalScore(source) }
      : {}),
    summary: readOptionalString(source, 'summary'),
    strengths: readOptionalFlexibleStringArray(source, 'strengths'),
    weaknesses: readOptionalFlexibleStringArray(source, 'weaknesses'),
    gapAnalysis: readFlexibleStringOrDefault(source, 'gapAnalysis'),
    followUpAdvice: readOptionalFlexibleStringArray(source, 'followUpAdvice'),
    capabilityScores: readCapabilityScores(
      source,
      'capabilityScores',
      errorCode
    ),
    riskFlags: readOptionalFlexibleStringArray(source, 'riskFlags'),
    suggestedDecision: readDecision(source, errorCode),
    ...(competencySignals.length > 0 ? { competencySignals } : {}),
    ...(decisionRationale ? { decisionRationale } : {}),
  };
};

const hasCandidateAssessmentSignal = (
  assessment: InterviewerAssessmentResult
): boolean =>
  Object.keys(assessment.dimensions ?? {}).length > 0 ||
  assessment.score !== undefined ||
  assessment.summary.trim().length > 0 ||
  assessment.strengths.length > 0 ||
  assessment.weaknesses.length > 0 ||
  assessment.gapAnalysis.trim().length > 0 ||
  assessment.followUpAdvice.length > 0 ||
  assessment.capabilityScores.length > 0 ||
  assessment.riskFlags.length > 0;

export const interpretCandidateAssessmentResult = (
  result: InterviewerReviewProviderResult | Record<string, unknown>
): CandidateAssessmentAiResult => {
  const parsed = parseJson(
    result,
    ASSESSMENT_ERROR,
    INTERVIEWER_ASSESSMENT_STRUCTURED_OUTPUT_CONFIG
  );
  const assessment = readAssessment(
    readRecord(parsed, 'assessment', ASSESSMENT_ERROR),
    ASSESSMENT_ERROR
  );
  if (!hasCandidateAssessmentSignal(assessment)) {
    throw new Error(ASSESSMENT_ERROR);
  }
  const nextQuestionRecord = isRecord(parsed.nextQuestion)
    ? parsed.nextQuestion
    : {};
  return {
    assessment,
    nextQuestion: {
      questionText: readOptionalString(nextQuestionRecord, 'questionText'),
      referenceAnswer: readReferenceAnswer(
        isRecord(nextQuestionRecord.referenceAnswer)
          ? readRecord(nextQuestionRecord, 'referenceAnswer', ASSESSMENT_ERROR)
          : readOptionalString(nextQuestionRecord, 'referenceAnswer'),
        ASSESSMENT_ERROR
      ),
      rationale: readOptionalString(nextQuestionRecord, 'rationale'),
      ...(() => {
        const evaluationFocus = readOptionalFlexibleStringArray(
          nextQuestionRecord,
          'evaluationFocus'
        );
        return evaluationFocus.length > 0 ? { evaluationFocus } : {};
      })(),
      ...(() => {
        const difficulty = readOptionalString(nextQuestionRecord, 'difficulty');
        return ['basic', 'intermediate', 'advanced'].includes(difficulty)
          ? {
              difficulty: difficulty as 'basic' | 'intermediate' | 'advanced',
            }
          : {};
      })(),
    },
  };
};

/** 面试官整轮 v2 AI 只返回语义解释和下一轮行动，不包含数值聚合。 */
export interface InterviewerSessionReviewV2AiResult
  extends InterviewerSessionNarrative {
  /** 按优先级排序的下一轮考察计划。 */
  nextRoundPlan: InterviewerNextRoundPlanItem[];
}

/** 从指定字段读取对象数组，畸形元素按字段级缺失处理。 */
const readObjectItems = (
  /** 已由公共结构化解析器恢复的根对象。 */ source: Record<string, unknown>,
  /** 目标对象数组字段。 */ key: string
): Record<string, unknown>[] =>
  Array.isArray(source[key]) ? source[key].filter(isRecord) : [];

/** 读取整轮 v2 能力主题，并为缺失 ID 提供当前结果内稳定的顺序 ID。 */
const readSessionCompetencyThemes = (
  /** 已解析根对象。 */ source: Record<string, unknown>
): InterviewerSessionNarrative['competencyThemes'] =>
  readObjectItems(source, 'competencyThemes').flatMap((item, index) => {
    const name = readOptionalString(item, 'name');
    const summary = readOptionalString(item, 'summary');
    if (!name && !summary) return [];
    const verdictValue = readOptionalString(item, 'verdict');
    const verdict = ['strength', 'mixed', 'risk', 'insufficient'].includes(
      verdictValue
    )
      ? (verdictValue as 'strength' | 'mixed' | 'risk' | 'insufficient')
      : 'insufficient';
    return [
      {
        id: readOptionalString(item, 'id') || `competency-${index + 1}`,
        name: name || summary,
        verdict,
        summary,
        supportingCardIds: readOptionalFlexibleStringArray(
          item,
          'supportingCardIds'
        ),
        concernCardIds: readOptionalFlexibleStringArray(item, 'concernCardIds'),
        nextProbe: readOptionalString(item, 'nextProbe'),
      },
    ];
  });

/** 读取整轮 v2 风险主题，未知严重度按低风险降级而不伪造高风险。 */
const readSessionRiskThemes = (
  /** 已解析根对象。 */ source: Record<string, unknown>
): InterviewerSessionNarrative['riskThemes'] =>
  readObjectItems(source, 'riskThemes').flatMap((item, index) => {
    const title = readOptionalString(item, 'title');
    const summary = readOptionalString(item, 'summary');
    if (!title && !summary) return [];
    const severityValue = readOptionalString(item, 'severity');
    const severity = ['high', 'medium', 'low'].includes(severityValue)
      ? (severityValue as 'high' | 'medium' | 'low')
      : 'low';
    return [
      {
        id: readOptionalString(item, 'id') || `risk-${index + 1}`,
        title: title || summary,
        severity,
        summary,
        evidenceCardIds: readOptionalFlexibleStringArray(
          item,
          'evidenceCardIds'
        ),
        verification: readOptionalString(item, 'verification'),
      },
    ];
  });

/** 读取整轮 v2 推荐结论，无法识别的建议始终降级为 unknown。 */
const readSessionRecommendation = (
  /** 已解析根对象。 */ source: Record<string, unknown>
): InterviewerSessionNarrative['recommendation'] => {
  const item = isRecord(source.recommendation) ? source.recommendation : {};
  const decisionValue = readOptionalString(item, 'decision');
  const decision = ['strong_yes', 'yes', 'mixed', 'no', 'unknown'].includes(
    decisionValue
  )
    ? (decisionValue as 'strong_yes' | 'yes' | 'mixed' | 'no' | 'unknown')
    : 'unknown';
  return {
    decision,
    rationale: readOptionalString(item, 'rationale'),
    supportingCardIds: readOptionalFlexibleStringArray(
      item,
      'supportingCardIds'
    ),
    reservations: readOptionalFlexibleStringArray(item, 'reservations'),
  };
};

/** 读取整轮 v2 下一轮计划，缺失优先级时按返回顺序补稳定序号。 */
const readSessionNextRoundPlan = (
  /** 已解析根对象。 */ source: Record<string, unknown>
): InterviewerNextRoundPlanItem[] =>
  readObjectItems(source, 'nextRoundPlan').flatMap((item, index) => {
    const objective = readOptionalString(item, 'objective');
    const suggestedQuestion = readOptionalString(item, 'suggestedQuestion');
    if (!objective && !suggestedQuestion) return [];
    const rawPriority = item.priority;
    const priority =
      typeof rawPriority === 'number' && Number.isFinite(rawPriority)
        ? Math.max(1, Math.round(rawPriority))
        : index + 1;
    return [
      {
        id: readOptionalString(item, 'id') || `next-round-${index + 1}`,
        priority,
        objective,
        suggestedQuestion,
        positiveSignal: readOptionalString(item, 'positiveSignal'),
        riskSignal: readOptionalString(item, 'riskSignal'),
      },
    ];
  });

/** 解析面试官整轮 v2 部分结果，并拒绝只有默认值的空响应。 */
export const interpretInterviewerSessionReviewV2Result = (
  /** 供应商原始文本或公共解析器已恢复对象。 */
  result: InterviewerReviewProviderResult | Record<string, unknown>
): InterviewerSessionReviewV2AiResult => {
  const parsed = parseJson(
    result,
    SESSION_ERROR,
    INTERVIEWER_SESSION_REVIEW_V2_STRUCTURED_OUTPUT_CONFIG
  );
  const overallSummary = readOptionalString(parsed, 'overallSummary');
  const competencyThemes = readSessionCompetencyThemes(parsed);
  const rawRiskStatus = readOptionalString(parsed, 'riskStatus');
  const riskStatus = ['identified', 'none', 'insufficient'].includes(
    rawRiskStatus
  )
    ? (rawRiskStatus as 'identified' | 'none' | 'insufficient')
    : undefined;
  const riskThemes = readSessionRiskThemes(parsed);
  const recommendation = readSessionRecommendation(parsed);
  const nextRoundPlan = readSessionNextRoundPlan(parsed);
  const hasSignal =
    (overallSummary &&
      overallSummary !== INTERVIEWER_SESSION_DEFAULT_SUMMARY) ||
    competencyThemes.length > 0 ||
    riskStatus !== undefined ||
    riskThemes.length > 0 ||
    recommendation.rationale.length > 0 ||
    nextRoundPlan.length > 0;
  if (!hasSignal) throw new Error(SESSION_ERROR);
  return {
    overallSummary,
    competencyThemes,
    ...(riskStatus ? { riskStatus } : {}),
    riskThemes,
    recommendation,
    nextRoundPlan,
  };
};

export const interpretInterviewerSessionReviewResult = (
  result: InterviewerReviewProviderResult | Record<string, unknown>
): InterviewerSessionReviewResult => {
  const parsed = parseJson(
    result,
    SESSION_ERROR,
    INTERVIEWER_SESSION_REVIEW_STRUCTURED_OUTPUT_CONFIG
  );
  const dimensionSummary = readCapabilityScores(
    parsed,
    'dimensionSummary',
    SESSION_ERROR
  );
  const nestedSections = readInterviewerSessionNestedSections(parsed);
  const strengths = mergeInterviewerReviewTextItems(
    readOptionalFlexibleStringArray(parsed, 'strengths'),
    nestedSections.strengths
  );
  const weaknesses = mergeInterviewerReviewTextItems(
    readOptionalFlexibleStringArray(parsed, 'weaknesses'),
    nestedSections.weaknesses
  );
  const nextRoundAdvice = mergeInterviewerReviewTextItems(
    readOptionalFlexibleStringArray(parsed, 'nextRoundAdvice'),
    nestedSections.nextRoundAdvice
  );
  const hiringRecommendation = readOptionalHiringRecommendation({
    hiringRecommendation:
      (readOptionalString(parsed, 'hiringRecommendation') !== 'unknown'
        ? readOptionalString(parsed, 'hiringRecommendation')
        : '') ||
      nestedSections.hiringRecommendation ||
      'unknown',
  });
  const hiringRecommendationDetail =
    nestedSections.hiringRecommendation ||
    (readOptionalString(parsed, 'hiringRecommendation') !== 'unknown'
      ? readOptionalString(parsed, 'hiringRecommendation')
      : '');
  const normalized = {
    ...parsed,
    strengths,
    weaknesses,
    hiringRecommendation,
    ...(hiringRecommendationDetail ? { hiringRecommendationDetail } : {}),
    nextRoundAdvice,
  };
  if (!hasInterviewerSessionSignal(normalized, dimensionSummary)) {
    throw new Error(SESSION_ERROR);
  }
  return {
    overallSummary: readString(parsed, 'overallSummary', SESSION_ERROR),
    dimensionSummary,
    strengths,
    weaknesses,
    hiringRecommendation,
    ...(hiringRecommendationDetail ? { hiringRecommendationDetail } : {}),
    nextRoundAdvice,
  };
};
