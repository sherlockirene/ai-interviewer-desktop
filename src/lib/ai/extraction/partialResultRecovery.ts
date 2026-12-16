// 上下文提取任务对公共 JSON 前缀恢复器的业务字段适配。

import { recoverPartialJsonObject } from '../structuredOutput/partialJsonRecovery';

export type PartialExtractionTarget = 'resume' | 'job';

/** 上下文截断结果恢复后的安全载荷。 */
export type PartialExtractionRecoveryResult = {
  /** 当前恢复结果对应的上下文任务类型。 */
  target: PartialExtractionTarget;
  /** 只包含完整字段或完整数组项的提取任务载荷。 */
  payload: Record<string, unknown>;
  /** 该载荷来自未完成的 Provider 原始响应。 */
  partial: true;
  /** 已经完整解析并保留的字段路径。 */
  recoveredPaths: string[];
  /** 因值未完成而主动丢弃的字段路径。 */
  discardedPaths: string[];
};

const RECOVERABLE_ROOT_FIELDS = new Set([
  'extractedInfo',
  'generatedTitle',
  'compactSummary',
]);

const isMeaningfulValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return true;
};

/**
 * 从上下文提取的截断原文恢复安全字段；完整 JSON 交给公共解析器处理。
 * @param rawText Provider 返回的上下文提取原始文本。
 * @param target 当前任务是简历还是岗位，写入恢复结果诊断。
 */
export const recoverPartialExtractionResult = (
  /** 当前上下文提取任务累计的原始 JSON 文本。 */
  rawText: string,
  /** 当前恢复结果对应的上下文提取类型。 */
  target: PartialExtractionTarget
): PartialExtractionRecoveryResult | null => {
  const recovered = recoverPartialJsonObject(rawText, {
    /** 允许保留 extractedInfo 内已经完成的直接字段和数组项。 */
    allowPartialObjectPaths: ['extractedInfo'],
  });
  if (!recovered) return null;

  const payload = Object.fromEntries(
    Object.entries(recovered.payload).filter(([key, value]) => {
      if (!RECOVERABLE_ROOT_FIELDS.has(key)) return false;
      return isMeaningfulValue(value) || key === 'extractedInfo';
    })
  );
  if (Object.keys(payload).length === 0) return null;

  return {
    target,
    payload,
    partial: true,
    recoveredPaths: recovered.recoveredPaths,
    discardedPaths: recovered.discardedPaths,
  };
};
