// AI 结构化输出公共解析入口，复用 extraction 已有的稳健解析组件。

import { InputSanitizer } from '../extraction/parser/InputSanitizer';
import {
  type NestedObjectRecoveryConfig,
  recoverMisnestedStrictObject,
  recoverNestedObjects,
} from '../extraction/parser/NestedObjectRecovery';
import { SchemaValidator } from '../extraction/parser/SchemaValidator';
import { StructureFlattener } from '../extraction/parser/StructureFlattener';
import type {
  FlattenConfig,
  ValidationConfig,
} from '../extraction/parser/types';
import { findDuplicateJsonKeys } from './jsonDuplicateKeyDiagnostics';
import { annotateAiTaskFailure } from '../aiTaskFailure';

/**
 * File Size and Split Recommendation
 * 本文件已进入拆分评估区；后续可把候选归一、重复键保护和恢复流水线拆到
 * structuredOutput/pipeline 下，本文件继续作为唯一公共解析入口。本次只扩展
 * 一个默认关闭的契约保护，避免把修复扩大为解析基础设施重写。
 */

/** AI 结构化输出候选内容；source 用于 debug 标记原始内容来自哪里。 */
export interface AiStructuredOutputCandidate {
  /** 候选来源，例如 rawText、summary、explanation、keyPoint。 */
  source: string;
  /** 候选原始内容，可以是文本，也可以是已解析对象。 */
  content: unknown;
}

/** AI 结构化输出解析配置；业务模块只声明字段校验，不重复实现解析流程。 */
export interface AiStructuredOutputConfig {
  /** 字段扁平化配置，用于兼容模型把字段包在额外对象里的情况。 */
  flatten?: Partial<FlattenConfig>;
  /** 字段校验配置，用于把模型输出归一为业务需要的数据形态。 */
  validation?: ValidationConfig;
  /** 畸形 JSON 的保结构恢复配置；未声明时保持现有解析行为。 */
  recovery?: NestedObjectRecoveryConfig;
  /** 重复键保护；只废弃显式声明的受污染根字段，未声明时维持旧行为。 */
  duplicateKeys?: {
    /** 包含任一重复子键时需要废弃的顶层字段。 */
    invalidateRootFields: string[];
  };
}

/** AI 结构化输出解析成功结果；包含主链路 debug 需要的诊断信息。 */
export interface AiStructuredOutputSuccess {
  /** 解析是否成功。 */
  success: true;
  /** 归一后的结构化数据。 */
  data: Record<string, unknown>;
  /** 命中的候选来源。 */
  source: string;
  /** 解析、扁平化、校验过程中产生的非致命告警。 */
  warnings: string[];
  /** 结构化结果完整度，partial 表示已用默认值补齐缺失字段。 */
  quality: 'complete' | 'partial';
  /** 归一化过程中发现缺失并已补默认值的字段名。 */
  missingFields: string[];
}

/** AI 结构化输出解析失败结果；保留 partialData 便于 debug 和降级。 */
export interface AiStructuredOutputFailure {
  /** 解析是否成功。 */
  success: false;
  /** 稳定错误信息。 */
  error: string;
  /** 最后一个失败候选来源。 */
  source: string;
  /** 能恢复出的部分数据。 */
  partialData: Record<string, unknown> | null;
}

export type AiStructuredOutputResult =
  | AiStructuredOutputSuccess
  | AiStructuredOutputFailure;

const DEFAULT_VALIDATION_CONFIG: ValidationConfig = {
  rules: {},
  strictMode: false,
};

const DEFAULT_SANITIZE_CONFIG = {
  mergeDuplicateKeys: 'last' as const,
  removeBom: true,
  fixQuotes: true,
  removeTrailingCommas: true,
};

const isObjectRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const extractFirstObjectText = (text: string): string | null => {
  const start = text.indexOf('{');
  if (start < 0) {
    return null;
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) {
      continue;
    }
    if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, index + 1);
      }
    }
  }
  return null;
};

const normalizeCandidates = (
  input: unknown | AiStructuredOutputCandidate[]
): AiStructuredOutputCandidate[] => {
  if (Array.isArray(input) && input.every(item => 'source' in item)) {
    return input;
  }
  if (typeof input !== 'string') {
    return [{ source: 'input', content: input }];
  }
  const objectText = extractFirstObjectText(input);
  return objectText && objectText !== input
    ? [
        { source: 'input', content: input },
        { source: 'extractedJson', content: objectText },
      ]
    : [{ source: 'input', content: input }];
};

const parseStrictObject = (
  candidate: unknown
): Record<string, unknown> | null => {
  if (typeof candidate !== 'string') {
    return null;
  }
  try {
    const parsed = JSON.parse(candidate) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

/**
 * 合并白名单恢复结果；对象字段补齐缺失子键，根级标量不覆盖现有值。
 * @param target 当前解析出的根对象。
 * @param recovered 声明式恢复得到的字段。
 */
const mergeRecoveredData = (
  target: Record<string, unknown>,
  recovered: Record<string, unknown>
): void => {
  for (const [field, recoveredValue] of Object.entries(recovered)) {
    const currentValue = target[field];
    if (isObjectRecord(currentValue) && isObjectRecord(recoveredValue)) {
      target[field] = { ...recoveredValue, ...currentValue };
      continue;
    }
    if (currentValue === undefined) {
      target[field] = recoveredValue;
    }
  }
};

const parseCandidate = (
  candidate: AiStructuredOutputCandidate,
  config: AiStructuredOutputConfig
): AiStructuredOutputSuccess | AiStructuredOutputFailure => {
  const sanitizer = new InputSanitizer();
  const flattener = new StructureFlattener();
  const validator = new SchemaValidator();
  const warnings: string[] = [];
  let partialData: Record<string, unknown> | null = null;

  try {
    const duplicateKeys =
      typeof candidate.content === 'string'
        ? findDuplicateJsonKeys(candidate.content)
        : [];
    const strictObject = parseStrictObject(candidate.content);
    const sanitized = strictObject
      ? { data: strictObject, warnings: [] }
      : sanitizer.sanitize(candidate.content, DEFAULT_SANITIZE_CONFIG);
    warnings.push(...sanitized.warnings);
    if (!isObjectRecord(sanitized.data)) {
      throw new Error('Structured output must be a JSON object');
    }
    const invalidRootFields = new Set(
      config.duplicateKeys?.invalidateRootFields ?? []
    );
    for (const duplicate of duplicateKeys) {
      if (!invalidRootFields.has(duplicate.rootField)) continue;
      delete sanitized.data[duplicate.rootField];
      warnings.push(
        `Duplicate JSON key "${duplicate.path}" invalidated root field "${duplicate.rootField}"`
      );
    }
    if (
      !strictObject &&
      typeof candidate.content === 'string' &&
      config.recovery
    ) {
      const recovered = recoverNestedObjects(
        candidate.content,
        config.recovery
      );
      mergeRecoveredData(sanitized.data, recovered.data);
      warnings.push(...recovered.warnings);
    }
    if (strictObject && config.recovery?.recoverMisnestedStrictJson) {
      const recovered = recoverMisnestedStrictObject(
        strictObject,
        config.recovery
      );
      mergeRecoveredData(sanitized.data, recovered.data);
      warnings.push(...recovered.warnings);
    }
    partialData = sanitized.data;

    const flattened = config.flatten
      ? flattener.flatten(sanitized.data, config.flatten as FlattenConfig)
      : { data: sanitized.data, warnings: [] };
    warnings.push(...flattened.warnings);
    partialData = flattened.data;

    const validated = validator.validate(
      flattened.data,
      config.validation ?? DEFAULT_VALIDATION_CONFIG
    );
    warnings.push(...validated.warnings);

    const missingFields = warnings.flatMap(warning => {
      const match = warning.match(/^.*field "([^"]+)" was missing/iu);
      return match?.[1] ? [match[1]] : [];
    });

    return {
      success: true,
      data: validated.data,
      source: candidate.source,
      warnings,
      quality: missingFields.length > 0 ? 'partial' : 'complete',
      missingFields,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      source: candidate.source,
      partialData,
    };
  }
};

export const parseAiStructuredObjectResult = (
  input: unknown | AiStructuredOutputCandidate[],
  config: AiStructuredOutputConfig = {}
): AiStructuredOutputResult => {
  let lastFailure: AiStructuredOutputFailure = {
    success: false,
    error: 'invalid_ai_structured_output',
    source: 'input',
    partialData: null,
  };

  for (const candidate of normalizeCandidates(input)) {
    const result = parseCandidate(candidate, config);
    if (result.success) {
      return result;
    }
    lastFailure = result;
  }

  return lastFailure;
};

/** 解析 AI 原始输出为对象；失败时抛出调用方传入的稳定错误码。 */
export const parseAiStructuredObject = (
  input: unknown,
  config: AiStructuredOutputConfig = {},
  errorCode = 'invalid_ai_structured_output'
): Record<string, unknown> => {
  const result = parseAiStructuredObjectResult(input, config);
  if (result.success) {
    return result.data;
  }
  throw annotateAiTaskFailure(
    new Error(errorCode || result.error),
    'task_schema'
  );
};
