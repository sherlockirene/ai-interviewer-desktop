// AI 结构化结果解析共享工具，供复盘、面试官评价等 raw-result 任务复用。

import {
  parseAiStructuredObject,
  type AiStructuredOutputConfig,
} from '../structuredOutput/parseAiStructuredOutput';

/** 枚举别名映射表；key 为模型可能输出的原始值，value 为内部稳定枚举值。 */
export type EnumAliasMap<T extends string> = Record<string, T>;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const extractFirstJsonObject = (text: string): string | null => {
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

export const parseJsonObject = (
  rawText: string,
  errorCode: string,
  config?: AiStructuredOutputConfig
): Record<string, unknown> => {
  try {
    return parseAiStructuredObject(rawText, config ?? {}, errorCode);
  } catch (error) {
    const objectText = extractFirstJsonObject(rawText);
    if (!objectText) {
      throw new Error(errorCode);
    }
    try {
      return parseAiStructuredObject(objectText, config ?? {}, errorCode);
    } catch {
      if (error instanceof Error && error.message === errorCode) {
        throw error;
      }
      throw new Error(errorCode);
    }
  }
};

export const readRecord = (
  source: Record<string, unknown>,
  key: string,
  errorCode: string
): Record<string, unknown> => {
  const value = source[key];
  if (!isRecord(value)) throw new Error(errorCode);
  return value;
};

export const readString = (
  source: Record<string, unknown>,
  key: string,
  errorCode: string
): string => {
  const value = source[key];
  if (typeof value !== 'string') throw new Error(errorCode);
  return value;
};

export const readOptionalString = (
  source: Record<string, unknown>,
  key: string
): string => {
  const value = source[key];
  return typeof value === 'string' ? value : '';
};

export const readOptionalFlexibleString = (
  source: Record<string, unknown>,
  key: string
): string => {
  const value = source[key];
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .join('\n');
  }
  return '';
};

export const readFlexibleString = (
  source: Record<string, unknown>,
  key: string,
  errorCode: string
): string => {
  const value = source[key];
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value) && value.every(item => typeof item === 'string')) {
    return value.join('\n');
  }
  throw new Error(errorCode);
};

export const readNumber = (
  source: Record<string, unknown>,
  key: string,
  errorCode: string
): number => {
  const value = source[key];
  if (typeof value !== 'number' || value < 0 || value > 100) {
    throw new Error(errorCode);
  }
  return value;
};

export const readFlexibleScore = (
  source: Record<string, unknown>,
  key: string,
  errorCode: string
): number => {
  const value = source[key];
  const textScore =
    typeof value === 'string'
      ? value
          .replace('%', '')
          .replace(/[^\d.-].*$/u, '')
          .trim()
      : '';
  const numeric =
    typeof value === 'number'
      ? value
      : textScore
        ? Number(textScore)
        : Number.NaN;
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new Error(errorCode);
  }
  const normalized = numeric <= 1 ? numeric * 100 : numeric;
  if (normalized > 100) {
    throw new Error(errorCode);
  }
  return Math.round(normalized);
};

/** 定性能力等级到百分制分数的通用映射，用于吸收模型中文评价。 */
const QUALITATIVE_SCORE_MAP: Record<string, number> = {
  优秀: 90,
  很好: 85,
  高: 85,
  良好: 75,
  中等: 60,
  一般: 55,
  较低: 40,
  低: 35,
  不足: 35,
  较差: 25,
  差: 20,
  未知: 50,
  无法判断: 50,
};

/** 结构化能力评分值，保留原始说明作为 evidence。 */
export type FlexibleCapabilityScoreValue = {
  /** 归一化后的 0 到 100 分数。 */
  score: number;
  /** 模型输出的原始说明文本。 */
  evidenceText: string;
};

const resolveQualitativeScore = (value: string): number | undefined => {
  const normalized = value.trim();
  for (const [label, score] of Object.entries(QUALITATIVE_SCORE_MAP)) {
    if (normalized === label || normalized.startsWith(label)) {
      return score;
    }
  }
  return undefined;
};

export const readFlexibleCapabilityScoreValue = (
  source: Record<string, unknown>,
  key: string,
  errorCode: string
): FlexibleCapabilityScoreValue => {
  const value = source[key];
  try {
    return {
      score: readFlexibleScore(source, key, errorCode),
      evidenceText: String(value),
    };
  } catch {
    if (typeof value !== 'string') {
      throw new Error(errorCode);
    }
    const score = resolveQualitativeScore(value);
    if (score == null) {
      throw new Error(errorCode);
    }
    return {
      score,
      evidenceText: value,
    };
  }
};

export const readStringArray = (
  source: Record<string, unknown>,
  key: string,
  errorCode: string
): string[] => {
  const value = source[key];
  if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) {
    throw new Error(errorCode);
  }
  return value;
};

const splitStructuredText = (value: string): string[] =>
  value
    .split(/\n+/)
    .map(item =>
      item
        .replace(/^\s*(?:[-*]|\d+[.、)]|[一二三四五六七八九十]+[、.])\s*/, '')
        .trim()
    )
    .filter(item => item.length > 0);

export const readFlexibleStringArray = (
  source: Record<string, unknown>,
  key: string,
  errorCode: string
): string[] => {
  const value = source[key];
  if (Array.isArray(value) && value.every(item => typeof item === 'string')) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return splitStructuredText(value);
  }
  throw new Error(errorCode);
};

export const readOptionalFlexibleStringArray = (
  source: Record<string, unknown>,
  key: string
): string[] => {
  const value = source[key];
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string');
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return splitStructuredText(value);
  }
  return [];
};

export const readEnumWithAliases = <T extends string>(
  source: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  aliases: EnumAliasMap<T>,
  errorCode: string
): T => {
  const value = source[key];
  const candidate =
    typeof value === 'string'
      ? value
      : Array.isArray(value) && typeof value[0] === 'string'
        ? value[0]
        : null;
  if (!candidate) {
    throw new Error(errorCode);
  }
  if ((allowed as readonly string[]).includes(candidate)) {
    return candidate as T;
  }
  const normalized = aliases[candidate.trim()];
  if (normalized) {
    return normalized;
  }
  for (const [alias, value] of Object.entries(aliases)) {
    if (candidate.includes(alias)) {
      return value;
    }
  }
  throw new Error(errorCode);
};
