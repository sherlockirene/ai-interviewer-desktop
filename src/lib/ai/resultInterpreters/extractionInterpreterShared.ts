// Shared normalization helpers for extraction result interpreters.

/**
 * File Size and Split Recommendation
 * 本文件超过 300 行，继续集中承担上下文结果的解析、清洗和质量判定；本次只接入
 * 本地 contextPrompt 构造，不拆分职责，避免扩大质量契约补缺范围。
 */

import { buildInterviewPromptContextFromExtractedInfo } from '../../../shared/interview-context/promptContext';
import { annotateAiTaskFailure } from '../aiTaskFailure';
import { adaptJobToSchema } from '../extraction/adapters/jobAdapter';
import { adaptResumeToSchema } from '../extraction/adapters/resumeAdapter';
import {
  type ExtractionProviderResult,
  parseExtractionPayload,
} from '../extraction/extractionPayloadParser';
import { unwrapPayload } from '../parsing/unwrap/unwrapPayload';
import {
  type RejectedContentPath,
  type TaskResultQuality,
  type TaskResultQualityPolicy,
  evaluateTaskResultQuality,
  sanitizeMeaningfulContent,
} from '../resultQuality/taskResultQuality';

export type ExtractionTarget = 'resume' | 'job';

type ExtractedValue = unknown;
type ExtractedInfoRecord = Record<string, ExtractedValue>;

export type ExtractionInterpreterDefaults = {
  /** 模型未提供标题时使用的任务默认标题。 */
  generatedTitle: string;
};

export type ExtractionInterpreterOutput<
  TExtractedInfo extends ExtractedInfoRecord,
> = {
  /** 归一化后的简历或岗位领域字段。 */
  extractedInfo: TExtractedInfo;
  /** 上下文面板使用的建议标题。 */
  generatedTitle: string;
  /** 上下文面板展示的紧凑摘要。 */
  compactSummary: string;
  /** 后续面试问答注入的上下文文本。 */
  contextPrompt: string;
  /** 当前请求绑定的核心完整度结果。 */
  quality: TaskResultQuality;
  /** Debug 使用的字段接受与拒绝诊断。 */
  qualityDiagnostics: {
    /** 最终保留的有效叶子字段路径。 */
    acceptedPaths: string[];
    /** 被语义清洗器丢弃的字段路径与稳定原因。 */
    rejectedPaths: RejectedContentPath[];
    /** 有效但未进入核心完整度分母的扩展字段路径。 */
    extensionPaths: string[];
  };
  /** Provider 返回的可选推理文本。 */
  reasoning?: string;
  /** 实际执行请求的 Provider 摘要。 */
  provider?: { id: string; displayName: string };
  /** 实际执行请求的模型标识。 */
  model?: string;
};

type FallbackSummaryBuilder<TExtractedInfo extends ExtractedInfoRecord> = (
  /** 已完成字段适配的当前任务提取结果。 */
  extractedInfo: TExtractedInfo
) => string;

const isObjectRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const EXTRACTION_METADATA_KEYS = new Set([
  'generatedTitle',
  'compactSummary',
  'contextPrompt',
]);
const QA_RESULT_FIELDS = new Set(['summary', 'keyPoints', 'explanation']);
const DEFAULT_FAILURE_SUMMARIES = new Set([
  '简历解析失败',
  '岗位解析失败',
  '暂无简介',
  '暂无简历信息',
  '暂无岗位信息',
]);
const COMMON_EXTRACTION_PLACEHOLDERS = new Set([
  '-',
  '--',
  '暂无',
  '未知',
  '不详',
  '不明确',
  '未提供',
  'n/a',
  'na',
  'none',
  'null',
  'undefined',
]);

/** 判断当前字符串是否是上下文任务明确不应展示或计分的占位内容。 */
const isExtractionPlaceholder = (
  /** 已去除首尾空白的字段值。 */ value: string
): boolean =>
  DEFAULT_FAILURE_SUMMARIES.has(value) ||
  COMMON_EXTRACTION_PLACEHOLDERS.has(value.toLocaleLowerCase());

const stripExtractionMetadata = (
  source: Record<string, unknown>
): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (EXTRACTION_METADATA_KEYS.has(key)) {
      continue;
    }
    result[key] = value;
  }
  return result;
};

/** 上下文输出不满足当前任务协议时抛出的稳定错误结构。 */
type InvalidExtractionPayloadError = Error & {
  /** 保持现有 UI 错误映射使用的稳定错误码。 */
  code: 'invalid_ai_result';
  /** Debug 中用于识别跨契约或畸形输出的原因。 */
  reason: 'invalid_extraction_payload';
  /** 统一任务链确认的失败阶段。 */
  aiTaskPhase: 'task_schema';
};

const createInvalidExtractionPayloadError = (): InvalidExtractionPayloadError =>
  annotateAiTaskFailure(
    Object.assign(new Error('invalid_extraction_payload'), {
      code: 'invalid_ai_result' as const,
      reason: 'invalid_extraction_payload' as const,
    }),
    'task_schema'
  ) as InvalidExtractionPayloadError;

/** 上下文结构合法但没有可用领域内容时抛出的稳定错误结构。 */
type EmptyExtractionResultError = Error & {
  /** 保持现有产品 fallback 使用的稳定错误码。 */
  code: 'invalid_ai_result';
  /** Debug 中用于区分语义空结果与结构错误的原因。 */
  reason: 'empty_extraction_result';
  /** 语义有效性属于当前 TaskSpec 的业务解释阶段。 */
  aiTaskPhase: 'task_interpret';
  /** 空结果仍需供 Debug 记录的版本化质量结果。 */
  quality: TaskResultQuality;
  /** 空结果仍需供 Debug 记录的字段级清洗诊断。 */
  qualityDiagnostics: ExtractionInterpreterOutput<ExtractedInfoRecord>['qualityDiagnostics'];
};

const createEmptyExtractionResultError = (
  /** 已计算完成的空结果质量。 */ quality: TaskResultQuality,
  /** 已计算完成的字段接受与拒绝诊断。 */ qualityDiagnostics: ExtractionInterpreterOutput<ExtractedInfoRecord>['qualityDiagnostics']
): EmptyExtractionResultError =>
  annotateAiTaskFailure(
    Object.assign(new Error('empty_extraction_result'), {
      code: 'invalid_ai_result' as const,
      reason: 'empty_extraction_result' as const,
      quality,
      qualityDiagnostics,
    }),
    'task_interpret'
  ) as EmptyExtractionResultError;

const normalizeExtractedInfo = <TExtractedInfo extends ExtractedInfoRecord>(
  /** 已按当前任务包装层解包的领域字段。 */ payload: Record<string, unknown>,
  /** 决定字段别名适配规则的上下文任务类型。 */ target: ExtractionTarget
): {
  /** 递归删除空内容后的领域字段。 */
  extractedInfo: TExtractedInfo;
  /** 最终保留的有效叶子字段路径。 */
  acceptedPaths: string[];
  /** 被语义清洗器丢弃的字段路径与稳定原因。 */
  rejectedPaths: RejectedContentPath[];
} => {
  const normalizedInfo = stripExtractionMetadata(payload);
  const adaptedInfo =
    target === 'resume'
      ? adaptResumeToSchema(normalizedInfo)
      : adaptJobToSchema(normalizedInfo);
  const sanitized = sanitizeMeaningfulContent(adaptedInfo, {
    isPlaceholder: isExtractionPlaceholder,
  });

  return {
    extractedInfo: (sanitized.value ?? {}) as TExtractedInfo,
    acceptedPaths: sanitized.acceptedPaths,
    rejectedPaths: sanitized.rejectedPaths,
  };
};

/** 判断原始对象是否只是 QA 结果或其包装，不把 QA 字段当作上下文扩展字段。 */
const isQaOnlyPayload = (
  /** Provider 恢复出的原始根对象。 */
  rawPayload: Record<string, unknown>,
  /** 通用包装层解包后的候选对象。 */
  unwrappedData: Record<string, unknown>,
  /** 通用解包器实际命中的包装路径。 */
  unwrapPath: string[]
): boolean => {
  const rawKeys = Object.keys(rawPayload);
  const hasQaRootField = rawKeys.some(key => QA_RESULT_FIELDS.has(key));
  const hasContextRoot = rawKeys.includes('extractedInfo');
  if (
    !hasContextRoot &&
    hasQaRootField &&
    rawKeys.every(
      key => QA_RESULT_FIELDS.has(key) || EXTRACTION_METADATA_KEYS.has(key)
    )
  ) {
    return true;
  }

  const unwrappedKeys = Object.keys(unwrappedData);
  return (
    !unwrapPath.includes('extractedInfo') &&
    unwrappedKeys.length > 0 &&
    unwrappedKeys.every(key => QA_RESULT_FIELDS.has(key))
  );
};

const hasTargetExtractionShape = (
  /** 公共解包器命中的包装路径。 */ unwrapPath: string[],
  /** 当前只允许解释的上下文任务类型。 */ target: ExtractionTarget
): boolean => {
  const oppositeTarget = target === 'resume' ? 'job' : 'resume';
  if (unwrapPath.includes(oppositeTarget)) {
    return false;
  }
  return true;
};

/** 归一化模型摘要或本地回退摘要，并保留原摘要拒绝原因。 */
const normalizeCompactSummary = (input: {
  /** 模型返回的原始摘要值。 */
  rawSummary: unknown;
  /** 根据已清洗结构字段生成的本地回退摘要。 */
  fallbackSummary: string;
}): {
  /** 最终允许展示的摘要。 */
  compactSummary: string;
  /** 摘要被接受时使用的稳定字段路径。 */
  acceptedPaths: string[];
  /** 模型原始摘要被拒绝时的字段诊断。 */
  rejectedPaths: RejectedContentPath[];
} => {
  const options = { isPlaceholder: isExtractionPlaceholder };
  const rawSummary = sanitizeMeaningfulContent(input.rawSummary, options);
  const candidate =
    typeof rawSummary.value === 'string'
      ? rawSummary.value
      : input.fallbackSummary;
  const finalSummary = sanitizeMeaningfulContent(candidate, options);
  const compactSummary =
    typeof finalSummary.value === 'string' ? finalSummary.value : '';

  return {
    compactSummary,
    acceptedPaths: compactSummary ? ['compactSummary'] : [],
    rejectedPaths:
      rawSummary.value === undefined
        ? rawSummary.rejectedPaths.map(rejection => ({
            ...rejection,
            path: 'compactSummary',
          }))
        : [],
  };
};

export type ExtractionInterpreterInput<
  TExtractedInfo extends ExtractedInfoRecord,
> = {
  /** 当前任务缺失可选字段时使用的默认值。 */
  defaults: ExtractionInterpreterDefaults;
  /** 根据已提取字段生成摘要的任务专用函数。 */
  buildFallbackSummary: FallbackSummaryBuilder<TExtractedInfo>;
  /** 当前解释器只允许处理的上下文任务类型。 */
  target: ExtractionTarget;
  /** 当前请求绑定的版本化质量契约。 */
  qualityPolicy: TaskResultQualityPolicy;
};

/**
 * Interprets extraction payloads with shared JSON parsing and fallback rules.
 */
export const interpretExtractionResult = <
  TExtractedInfo extends ExtractedInfoRecord,
>(
  /** Provider transport 返回的原始任务结果。 */
  result: ExtractionProviderResult,
  input: ExtractionInterpreterInput<TExtractedInfo>
): ExtractionInterpreterOutput<TExtractedInfo> => {
  const parsedPayload = parseExtractionPayload(result, input.target);
  if (!parsedPayload) {
    throw createInvalidExtractionPayloadError();
  }

  const rawPayload = parsedPayload.payload;
  const unwrapped = unwrapPayload(rawPayload, {
    mode: input.target,
    maxDepth: 8,
  });
  if (!isObjectRecord(unwrapped.data)) {
    throw createInvalidExtractionPayloadError();
  }

  const qaOnlyPayload = isQaOnlyPayload(
    rawPayload,
    unwrapped.data,
    unwrapped.path
  );
  const normalized = qaOnlyPayload
    ? {
        /** QA-only 结果没有可交给上下文业务的结构字段。 */
        extractedInfo: {} as TExtractedInfo,
        acceptedPaths: [],
        rejectedPaths: [],
      }
    : normalizeExtractedInfo<TExtractedInfo>(unwrapped.data, input.target);
  const { extractedInfo } = normalized;
  const normalizedSummary = normalizeCompactSummary({
    rawSummary: qaOnlyPayload ? undefined : rawPayload.compactSummary,
    fallbackSummary: input.buildFallbackSummary(extractedInfo),
  });
  if (!hasTargetExtractionShape(unwrapped.path, input.target)) {
    throw createInvalidExtractionPayloadError();
  }
  const evaluatedQuality = evaluateTaskResultQuality({
    data: extractedInfo,
    additionalDisplayContent: [normalizedSummary.compactSummary],
    policy: input.qualityPolicy,
  });
  // 截断响应即使覆盖了全部核心字段，也只能标记为 partial；覆盖率仍独立保留。
  const quality =
    parsedPayload.partial && evaluatedQuality.state === 'complete'
      ? { ...evaluatedQuality, state: 'partial' as const }
      : evaluatedQuality;

  const interpretedResult: ExtractionInterpreterOutput<TExtractedInfo> = {
    extractedInfo,
    generatedTitle:
      typeof rawPayload.generatedTitle === 'string' &&
      rawPayload.generatedTitle.trim()
        ? rawPayload.generatedTitle.trim()
        : input.defaults.generatedTitle,
    compactSummary: normalizedSummary.compactSummary,
    contextPrompt: buildInterviewPromptContextFromExtractedInfo(
      input.target,
      extractedInfo
    ),
    quality,
    qualityDiagnostics: {
      acceptedPaths: [
        ...normalized.acceptedPaths,
        ...normalizedSummary.acceptedPaths,
      ],
      rejectedPaths: [
        ...normalized.rejectedPaths,
        ...(parsedPayload.discardedPaths ?? []).map(path => ({
          path,
          reason: 'truncated' as const,
        })),
        ...normalizedSummary.rejectedPaths,
      ],
      extensionPaths: quality.extensionPaths,
    },
    reasoning: result.reasoning,
    provider: result.provider,
    model: result.model,
  };
  if (quality.state === 'empty') {
    throw createEmptyExtractionResultError(
      quality,
      interpretedResult.qualityDiagnostics
    );
  }
  return interpretedResult;
};
