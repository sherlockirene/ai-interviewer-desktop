// 复盘结果解析器，用于校验 AI 原始 JSON 输出。

import type { AiStructuredOutputConfig } from '../structuredOutput/parseAiStructuredOutput';
import type { AiProviderTransportResult } from '../types';
import {
  isRecord,
  parseJsonObject,
  readOptionalFlexibleString,
  readOptionalFlexibleStringArray,
  readOptionalString,
  readString,
} from './resultInterpreterParsing';

/**
 * File Size and Split Recommendation
 * 本文件同时兼容单卡、整轮、旧版和新版复盘解析，已超过 500 行。后续应按
 * card/session 与 legacy/v2 拆分，继续由当前文件重导出公共入口；本次只增加
 * 已有整轮 v2 契约的状态字段读取，不扩大解析职责。
 */

/** 复盘解析器只依赖统一 Provider transport 的原始文本。 */
export type ReplayReviewProviderResult = AiProviderTransportResult;

/** 复盘任务优先级，限制模型只能返回这三个稳定枚举值。 */
export type ReplayReviewPriority = 'high' | 'medium' | 'low';

/** 单卡回答正确性评估，unknown 表示模型无法可靠判断。 */
export type ReplayCardReviewCorrectness =
  | 'correct'
  | 'partial'
  | 'incorrect'
  | 'unknown';

/** 五维回答质量模型使用的稳定维度 ID。 */
export type ReplayReviewDimensionId =
  | 'relevance'
  | 'reliability'
  | 'coverage'
  | 'substantiation'
  | 'clarity';

/** 单卡复盘允许模型返回的固定五维字段，也是畸形对象恢复白名单。 */
const REPLAY_REVIEW_DIMENSION_IDS: readonly ReplayReviewDimensionId[] = [
  'relevance',
  'reliability',
  'coverage',
  'substantiation',
  'clarity',
];

/** 面试者在单个维度下的可选改进诊断；低能力模型可只返回部分字段。 */
export type ReplayCandidateDimensionDetail = {
  /** 当前维度中值得保留的表现。 */
  strength?: string;
  /** 当前维度最影响回答效果的缺口。 */
  gap?: string;
  /** 下一次回答可直接执行的改进动作。 */
  improvementAction?: string;
  /** 只针对当前维度的短改写示例。 */
  rewriteExample?: string;
};

/** 模型返回的单维度分数、证据和可选诊断。 */
export type ReplayCandidateDimension = {
  /** 0 到 100 的维度分；解析时规范化为最接近的 5 倍数。 */
  score?: number;
  /** 支撑当前分数的简短可核对依据。 */
  evidence?: string;
  /** 当前维度的面试者改进诊断。 */
  detail?: ReplayCandidateDimensionDetail;
};

/** 按固定 ID 保留的五维部分输出。 */
export type ReplayCandidateDimensions = Partial<
  Record<ReplayReviewDimensionId, ReplayCandidateDimension>
>;

/** 面试者单卡的全局总结与完整改写；允许模型只返回部分字段。 */
export type ReplayCandidateOverall = {
  /** 当前回答的一句话全局总结。 */
  summary?: string;
  /** 基于整题的单自然段完整改写示例。 */
  fullRewriteExample?: string;
};

export type ReplayCardCandidateAssessment = {
  /** 候选人回答正确性，unknown 表示模型无法可靠判断。 */
  correctness: ReplayCardReviewCorrectness;
  /** 候选人回答中值得保留的优点。 */
  strengths: string[];
  /** 候选人回答中需要补齐的不足。 */
  weaknesses: string[];
  /** 参考答案与候选答案之间的差距分析。 */
  gapAnalysis: string;
  /** 下一次复习或表达时的改进建议。 */
  improvementAdvice: string[];
};

export type ReplayCardReviewResult = {
  /** 题目原本考察的能力或意图。 */
  intent: string;
  /** 期望候选人展示出的能力点。 */
  expectedCapabilities: string[];
  /** 固定五维的部分评分与诊断；没有候选人回答时应省略。 */
  dimensions?: ReplayCandidateDimensions;
  /** 当前回答的全局总结与完整改写；没有候选人回答时应省略。 */
  overall?: ReplayCandidateOverall;
  /** 弱模型未按维度拆分时返回的全局兜底洞察，不归属于任何单一维度。 */
  globalDetail?: ReplayCandidateDimensionDetail;
  /** 候选人回答评估，缺失时表示未提供候选答案。 */
  candidateAssessment?: ReplayCardCandidateAssessment;
  /** 复习这张卡片时应优先关注的内容。 */
  reviewFocus: string;
  /** 当前卡片在复盘中的优先级。 */
  priority?: ReplayReviewPriority;
};

export type ReplaySessionPriorityCard = {
  /** 需要优先复习的卡片 ID。 */
  cardId: string;
  /** 该卡片进入优先列表的原因。 */
  reason: string;
  /** 该卡片下一步复习重点。 */
  reviewFocus: string;
  /** 该卡片在整场复盘中的优先级。 */
  priority: ReplayReviewPriority;
};

export type ReplaySessionReviewResult = {
  /** 整场复盘的总体结论。 */
  overallSummary: string;
  /** 本场面试暴露出的能力主题。 */
  capabilityThemes: unknown[];
  /** 候选人整体优势。 */
  strengths: string[];
  /** 候选人整体短板。 */
  weaknesses: string[];
  /** 需要优先回看的卡片清单。 */
  priorityCards: ReplaySessionPriorityCard[];
  /** 后续学习计划条目。 */
  nextStudyPlan: unknown[];
};

/** 整轮 v2 AI 返回的一条短编号证据。 */
export interface ReplaySessionEvidence {
  /** 本次请求内的短证据编号。 */
  evidenceId: string;
}

/** 整轮 v2 AI 对一个固定维度的跨题解释。 */
export interface ReplaySessionDimensionInsight {
  /** 当前维度总体判断。 */
  summary: string;
  /** 允许弱模型部分返回的代表证据。 */
  representativeEvidence: ReplaySessionEvidence[];
  /** 多题反复出现的主要缺口。 */
  recurringGap: string;
  /** 下一次回答可执行的动作。 */
  nextAction: string;
}

/** 整轮 v2 AI 只返回语义解释和复习行动，不拥有数值聚合。 */
export interface ReplaySessionReviewV2Result {
  /** 整轮表现总评。 */
  overallSummary: string;
  /** 对本轮变化的边界解释。 */
  trendExplanation: string;
  /** 多题稳定出现的优势。 */
  stableStrengths: string[];
  /** 模型是否识别到跨题重复缺口。 */
  recurringGapStatus?: 'identified' | 'none' | 'insufficient';
  /** 多题反复出现的缺口。 */
  recurringGaps: string[];
  /** 弱模型允许只返回部分固定维度。 */
  dimensionInsights: Partial<
    Record<ReplayReviewDimensionId, ReplaySessionDimensionInsight>
  >;
  /** AI 对客户端优先卡候选项的解释。 */
  priorityCardExplanations: Array<{
    /** 本次请求内的短证据编号。 */
    evidenceId: string;
    /** 当前卡优先复习的原因。 */
    reason: string;
  }>;
  /** AI 生成的轻量复习阶段。 */
  studyPhases: Array<{
    /** 阶段稳定序号。 */
    order: number;
    /** 阶段名称。 */
    title: string;
    /** 阶段目标。 */
    objective: string;
    /** 可直接执行的动作。 */
    actions: string[];
    /** 本次请求内引用的短证据编号。 */
    relatedEvidenceIds: string[];
    /** 可观察的完成标准。 */
    successCriteria: string;
  }>;
}

const REPLAY_SESSION_DEFAULT_SUMMARY = '暂无整轮复盘总结';

/** 单卡复盘结构化输出归一化配置，缺失字段由公共 AI 层补默认值。 */
export const REPLAY_CARD_REVIEW_STRUCTURED_OUTPUT_CONFIG: AiStructuredOutputConfig =
  {
    recovery: {
      objectFields: {
        dimensions: REPLAY_REVIEW_DIMENSION_IDS,
      },
      boundaryFields: {
        dimensions: ['overall', 'candidateAnswerText'],
        overall: ['candidateAnswerText', 'reviewFocus', 'priority'],
      },
      stringFields: {
        overall: ['summary', 'fullRewriteExample'],
      },
      recoverMisnestedStrictJson: true,
      rootFields: ['overall', 'reviewFocus', 'priority'],
    },
    validation: {
      rules: {
        intent: {
          type: 'string',
          required: true,
          default: '',
        },
        expectedCapabilities: {
          type: 'stringArray',
          required: true,
          default: [],
        },
        reviewFocus: {
          type: 'string',
          required: true,
          default: '',
        },
        priority: {
          type: 'string',
          required: true,
          default: '',
        },
      },
      strictMode: false,
    },
  };

/** 整轮复盘结构化输出归一化配置，保证聚合结果可部分展示。 */
export const REPLAY_SESSION_REVIEW_STRUCTURED_OUTPUT_CONFIG: AiStructuredOutputConfig =
  {
    validation: {
      rules: {
        overallSummary: {
          type: 'string',
          required: true,
          default: REPLAY_SESSION_DEFAULT_SUMMARY,
        },
        capabilityThemes: {
          type: 'stringArray',
          required: true,
          default: [],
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
        priorityCards: {
          type: 'objectArray',
          required: true,
          default: [],
        },
        nextStudyPlan: {
          type: 'stringArray',
          required: true,
          default: [],
        },
      },
      strictMode: false,
    },
  };

/** 整轮复盘 v2 结构化输出配置，允许弱模型按区块部分返回。 */
export const REPLAY_SESSION_REVIEW_V2_STRUCTURED_OUTPUT_CONFIG: AiStructuredOutputConfig =
  {
    validation: {
      rules: {
        overallSummary: {
          type: 'string',
          required: true,
          default: REPLAY_SESSION_DEFAULT_SUMMARY,
        },
        trendExplanation: { type: 'string', required: false, default: '' },
        stableStrengths: { type: 'stringArray', required: false, default: [] },
        recurringGapStatus: { type: 'string', required: false, default: '' },
        recurringGaps: { type: 'stringArray', required: false, default: [] },
        dimensionInsights: { type: 'object', required: false, default: {} },
        priorityCardExplanations: {
          type: 'objectArray',
          required: false,
          default: [],
        },
        studyPhases: { type: 'objectArray', required: false, default: [] },
      },
      strictMode: false,
    },
  };

const parseReplayJson = (
  result: ReplayReviewProviderResult | Record<string, unknown>,
  errorCode: string,
  config: AiStructuredOutputConfig
): Record<string, unknown> => {
  if (isRecord(result) && !('rawText' in result)) {
    return result;
  }
  const rawText = typeof result.rawText === 'string' ? result.rawText : '';
  return parseJsonObject(rawText, errorCode, config);
};

const hasCardReviewSignal = (review: ReplayCardReviewResult): boolean =>
  review.intent.trim().length > 0 ||
  review.expectedCapabilities.length > 0 ||
  review.dimensions !== undefined ||
  review.overall !== undefined ||
  review.globalDetail !== undefined ||
  review.candidateAssessment !== undefined ||
  review.reviewFocus.trim().length > 0;

const hasSessionReviewSignal = (
  payload: Record<string, unknown>,
  priorityCards: ReplaySessionPriorityCard[]
): boolean =>
  readOptionalString(payload, 'overallSummary').trim() !==
    REPLAY_SESSION_DEFAULT_SUMMARY ||
  readStructuredArray(payload, 'capabilityThemes').length > 0 ||
  readOptionalFlexibleStringArray(payload, 'strengths').length > 0 ||
  readOptionalFlexibleStringArray(payload, 'weaknesses').length > 0 ||
  priorityCards.length > 0 ||
  readStructuredArray(payload, 'nextStudyPlan').length > 0;

/**
 * 保留模型返回的数组结构，展示层再根据值类型选择列表或表格。
 * @param source 原始整轮复盘对象。
 * @param key 需要读取的字段名。
 */
const readStructuredArray = (
  source: Record<string, unknown>,
  key: string
): unknown[] => {
  const value = source[key];
  if (Array.isArray(value)) {
    return value;
  }
  return readOptionalFlexibleStringArray(source, key);
};

const readPriority = (
  source: Record<string, unknown>,
  errorCode: string
): ReplayReviewPriority => {
  const value = source.priority;
  if (value === 'high' || value === 'medium' || value === 'low') {
    return value;
  }
  if (typeof value !== 'string') {
    throw new Error(errorCode);
  }
  const normalized = value.trim();
  if (
    normalized.includes('高') ||
    normalized.includes('紧急') ||
    normalized.includes('重要')
  ) {
    return 'high';
  }
  if (normalized.includes('中') || normalized.includes('一般')) {
    return 'medium';
  }
  if (normalized.includes('低') || normalized.includes('轻')) {
    return 'low';
  }
  throw new Error(errorCode);
};

const readOptionalPriority = (
  source: Record<string, unknown>
): ReplayReviewPriority | undefined => {
  try {
    return readPriority(source, 'invalid_replay_card_review');
  } catch {
    return undefined;
  }
};

const readCorrectness = (
  source: Record<string, unknown>,
  errorCode: string
): ReplayCardReviewCorrectness => {
  const value = source.correctness;
  if (
    value === 'correct' ||
    value === 'partial' ||
    value === 'incorrect' ||
    value === 'unknown'
  ) {
    return value;
  }
  if (typeof value !== 'string') {
    throw new Error(errorCode);
  }
  const normalized = value.trim();
  if (normalized.includes('完全') || normalized === '正确') {
    return 'correct';
  }
  if (
    normalized.includes('基本') ||
    normalized.includes('部分') ||
    normalized.includes('不完整')
  ) {
    return 'partial';
  }
  if (normalized.includes('错误') || normalized.includes('不正确')) {
    return 'incorrect';
  }
  if (normalized.includes('未知') || normalized.includes('无法判断')) {
    return 'unknown';
  }
  throw new Error(errorCode);
};

const readCandidateAssessment = (
  source: Record<string, unknown>,
  errorCode: string
): ReplayCardCandidateAssessment | undefined => {
  const value = source.candidateAssessment;
  if (value === undefined) {
    return undefined;
  }
  if (!isRecord(value)) {
    throw new Error(errorCode);
  }
  const gapAnalysis =
    readOptionalFlexibleString(value, 'gapAnalysis') ||
    readOptionalFlexibleString(value, 'details');
  try {
    return {
      correctness: readCorrectness(value, errorCode),
      strengths: readOptionalFlexibleStringArray(value, 'strengths'),
      weaknesses: readOptionalFlexibleStringArray(value, 'weaknesses'),
      gapAnalysis,
      improvementAdvice: readOptionalFlexibleStringArray(
        value,
        'improvementAdvice'
      ),
    };
  } catch {
    return undefined;
  }
};

const readOptionalTextField = (
  source: Record<string, unknown>,
  key: string
): string | undefined => {
  const value = source[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};

const readNormalizedDimensionScore = (value: unknown): number | undefined => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }
  return Math.round(Math.min(100, Math.max(0, value)) / 5) * 5;
};

const readCandidateDimensionDetail = (
  value: unknown
): ReplayCandidateDimensionDetail | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }
  const detail: ReplayCandidateDimensionDetail = {
    strength: readOptionalTextField(value, 'strength'),
    gap: readOptionalTextField(value, 'gap'),
    improvementAction: readOptionalTextField(value, 'improvementAction'),
    rewriteExample: readOptionalTextField(value, 'rewriteExample'),
  };
  const present = Object.fromEntries(
    Object.entries(detail).filter(([, field]) => field !== undefined)
  ) as ReplayCandidateDimensionDetail;
  return Object.keys(present).length > 0 ? present : undefined;
};

const readCandidateDimensions = (
  source: Record<string, unknown>
): ReplayCandidateDimensions | undefined => {
  if (!isRecord(source.dimensions)) {
    return undefined;
  }
  const dimensions: ReplayCandidateDimensions = {};
  for (const dimensionId of REPLAY_REVIEW_DIMENSION_IDS) {
    const rawDimension = source.dimensions[dimensionId];
    const scalarScore = readNormalizedDimensionScore(rawDimension);
    if (scalarScore !== undefined) {
      dimensions[dimensionId] = { score: scalarScore };
      continue;
    }
    if (!isRecord(rawDimension)) {
      continue;
    }
    const dimension: ReplayCandidateDimension = {
      score: readNormalizedDimensionScore(rawDimension.score),
      evidence: readOptionalTextField(rawDimension, 'evidence'),
      detail: readCandidateDimensionDetail(rawDimension.detail),
    };
    const present = Object.fromEntries(
      Object.entries(dimension).filter(([, field]) => field !== undefined)
    ) as ReplayCandidateDimension;
    if (Object.keys(present).length > 0) {
      dimensions[dimensionId] = present;
    }
  }
  return Object.keys(dimensions).length > 0 ? dimensions : undefined;
};

const readCandidateOverall = (
  source: Record<string, unknown>
): ReplayCandidateOverall | undefined => {
  if (!isRecord(source.overall)) {
    return undefined;
  }
  const overall: ReplayCandidateOverall = {
    summary: readOptionalTextField(source.overall, 'summary'),
    fullRewriteExample: readOptionalTextField(
      source.overall,
      'fullRewriteExample'
    ),
  };
  const present = Object.fromEntries(
    Object.entries(overall).filter(([, field]) => field !== undefined)
  ) as ReplayCandidateOverall;
  return Object.keys(present).length > 0 ? present : undefined;
};

/**
 * 将数组或以卡片 ID 为键的对象归一化为卡片条目，避免有效字段被丢弃。
 * @param value 模型返回的优先复习卡片字段。
 */
const normalizePriorityCardEntries = (value: unknown): unknown[] => {
  if (Array.isArray(value)) {
    if (
      value.length === 1 &&
      isRecord(value[0]) &&
      !Object.hasOwn(value[0], 'cardId')
    ) {
      return normalizePriorityCardEntries(value[0]);
    }
    return value;
  }
  if (!isRecord(value)) {
    return [];
  }
  if (Object.hasOwn(value, 'cardId')) {
    return [value];
  }
  return Object.entries(value).flatMap(([cardId, detail]) =>
    isRecord(detail) ? [{ cardId, ...detail }] : []
  );
};

const readPriorityCards = (
  source: Record<string, unknown>,
  errorCode: string
): ReplaySessionPriorityCard[] => {
  return normalizePriorityCardEntries(source.priorityCards).flatMap(item => {
    if (!isRecord(item)) {
      return [];
    }
    const cardId = readOptionalString(item, 'cardId').trim();
    if (!cardId) {
      return [];
    }
    try {
      return [
        {
          cardId,
          reason: readOptionalFlexibleString(item, 'reason'),
          reviewFocus: readOptionalFlexibleString(item, 'reviewFocus'),
          priority: readPriority(item, errorCode),
        },
      ];
    } catch {
      return [
        {
          cardId,
          reason: readOptionalFlexibleString(item, 'reason'),
          reviewFocus: readOptionalFlexibleString(item, 'reviewFocus'),
          priority: 'medium' as const,
        },
      ];
    }
  });
};

/**
 * 将单卡复盘原始 JSON 解析为经过校验的结果。
 */
export const interpretReplayCardReviewResult = (
  result: ReplayReviewProviderResult | Record<string, unknown>
): ReplayCardReviewResult => {
  const errorCode = 'invalid_replay_card_review';
  const payload = parseReplayJson(
    result,
    errorCode,
    REPLAY_CARD_REVIEW_STRUCTURED_OUTPUT_CONFIG
  );
  const review: ReplayCardReviewResult = {
    intent: readString(payload, 'intent', errorCode),
    expectedCapabilities: readOptionalFlexibleStringArray(
      payload,
      'expectedCapabilities'
    ).slice(0, 4),
    dimensions: readCandidateDimensions(payload),
    overall: readCandidateOverall(payload),
    globalDetail: readCandidateDimensionDetail(payload.details),
    candidateAssessment: readCandidateAssessment(payload, errorCode),
    reviewFocus: readOptionalFlexibleString(payload, 'reviewFocus'),
    priority: readOptionalPriority(payload),
  };
  if (!hasCardReviewSignal(review)) {
    throw new Error(errorCode);
  }
  return Object.fromEntries(
    Object.entries(review).filter(([, field]) => field !== undefined)
  ) as ReplayCardReviewResult;
};

/** 读取整轮 v2 的部分维度解释，畸形维度按字段缺失处理。 */
const readSessionDimensionInsights = (
  /** 公共结构化解析器恢复的根对象。 */ source: Record<string, unknown>
): ReplaySessionReviewV2Result['dimensionInsights'] => {
  const value = isRecord(source.dimensionInsights)
    ? source.dimensionInsights
    : {};
  return Object.fromEntries(
    REPLAY_REVIEW_DIMENSION_IDS.flatMap(dimensionId => {
      const insight = value[dimensionId];
      if (!isRecord(insight)) return [];
      const summary = readOptionalFlexibleString(insight, 'summary');
      const recurringGap = readOptionalFlexibleString(insight, 'recurringGap');
      const nextAction = readOptionalFlexibleString(insight, 'nextAction');
      const representativeEvidence = Array.isArray(
        insight.representativeEvidence
      )
        ? insight.representativeEvidence.flatMap(item => {
            if (!isRecord(item)) return [];
            const evidenceId = readOptionalString(item, 'evidenceId').trim();
            return evidenceId ? [{ evidenceId }] : [];
          })
        : [];
      if (
        !summary &&
        !recurringGap &&
        !nextAction &&
        representativeEvidence.length === 0
      ) {
        return [];
      }
      return [
        [
          dimensionId,
          { summary, representativeEvidence, recurringGap, nextAction },
        ] as const,
      ];
    })
  );
};

/** 解析面试者整轮 v2 部分结果，并拒绝只有默认值的空响应。 */
export const interpretReplaySessionReviewV2Result = (
  /** 供应商原始结果或公共解析器已恢复对象。 */
  result: ReplayReviewProviderResult | Record<string, unknown>
): ReplaySessionReviewV2Result => {
  const errorCode = 'invalid_replay_session_review';
  const payload = parseReplayJson(
    result,
    errorCode,
    REPLAY_SESSION_REVIEW_V2_STRUCTURED_OUTPUT_CONFIG
  );
  const overallSummary = readOptionalString(payload, 'overallSummary');
  const trendExplanation = readOptionalFlexibleString(
    payload,
    'trendExplanation'
  );
  const stableStrengths = readOptionalFlexibleStringArray(
    payload,
    'stableStrengths'
  );
  const rawRecurringGapStatus = readOptionalString(
    payload,
    'recurringGapStatus'
  );
  const recurringGapStatus = ['identified', 'none', 'insufficient'].includes(
    rawRecurringGapStatus
  )
    ? (rawRecurringGapStatus as 'identified' | 'none' | 'insufficient')
    : undefined;
  const recurringGaps = readOptionalFlexibleStringArray(
    payload,
    'recurringGaps'
  );
  const dimensionInsights = readSessionDimensionInsights(payload);
  const priorityCardExplanations = Array.isArray(
    payload.priorityCardExplanations
  )
    ? payload.priorityCardExplanations.flatMap(item => {
        if (!isRecord(item)) return [];
        const evidenceId = readOptionalString(item, 'evidenceId').trim();
        if (!evidenceId) return [];
        return [
          {
            evidenceId,
            reason: readOptionalFlexibleString(item, 'reason'),
          },
        ];
      })
    : [];
  const studyPhases = Array.isArray(payload.studyPhases)
    ? payload.studyPhases.flatMap((item, index) => {
        if (!isRecord(item)) return [];
        const title = readOptionalFlexibleString(item, 'title');
        const objective = readOptionalFlexibleString(item, 'objective');
        if (!title && !objective) return [];
        const rawOrder = item.order;
        return [
          {
            order:
              typeof rawOrder === 'number' && Number.isFinite(rawOrder)
                ? Math.max(1, Math.round(rawOrder))
                : index + 1,
            title,
            objective,
            actions: readOptionalFlexibleStringArray(item, 'actions'),
            relatedEvidenceIds: readOptionalFlexibleStringArray(
              item,
              'relatedEvidenceIds'
            ),
            successCriteria: readOptionalFlexibleString(
              item,
              'successCriteria'
            ),
          },
        ];
      })
    : [];
  const hasSignal =
    (overallSummary && overallSummary !== REPLAY_SESSION_DEFAULT_SUMMARY) ||
    trendExplanation ||
    stableStrengths.length > 0 ||
    recurringGapStatus !== undefined ||
    recurringGaps.length > 0 ||
    Object.keys(dimensionInsights).length > 0 ||
    priorityCardExplanations.length > 0 ||
    studyPhases.length > 0;
  if (!hasSignal) throw new Error(errorCode);
  return {
    overallSummary,
    trendExplanation,
    stableStrengths,
    ...(recurringGapStatus ? { recurringGapStatus } : {}),
    recurringGaps,
    dimensionInsights,
    priorityCardExplanations,
    studyPhases,
  };
};

/**
 * 将整场复盘原始 JSON 解析为经过校验的结果。
 */
export const interpretReplaySessionReviewResult = (
  result: ReplayReviewProviderResult | Record<string, unknown>
): ReplaySessionReviewResult => {
  const errorCode = 'invalid_replay_session_review';
  const payload = parseReplayJson(
    result,
    errorCode,
    REPLAY_SESSION_REVIEW_STRUCTURED_OUTPUT_CONFIG
  );
  const priorityCards = readPriorityCards(payload, errorCode);
  if (!hasSessionReviewSignal(payload, priorityCards)) {
    throw new Error(errorCode);
  }
  return {
    overallSummary: readString(payload, 'overallSummary', errorCode),
    capabilityThemes: readStructuredArray(payload, 'capabilityThemes'),
    strengths: readOptionalFlexibleStringArray(payload, 'strengths'),
    weaknesses: readOptionalFlexibleStringArray(payload, 'weaknesses'),
    priorityCards,
    nextStudyPlan: readStructuredArray(payload, 'nextStudyPlan'),
  };
};
