// AI 畸形 JSON 的具名嵌套对象恢复器，保留业务对象层级而不做全局拍平。

import {
  findMalformedJsonFieldToken,
  findMalformedJsonObjectStart,
} from './MalformedJsonFieldScanner';
import {
  type NestedStringRecoveryConfig,
  recoverNestedStrings,
} from './NestedStringRecovery';

/** 需要从单个父对象中恢复的稳定子字段配置。 */
export interface NestedObjectRecoveryConfig extends NestedStringRecoveryConfig {
  /** 父字段名到允许恢复的子字段名列表。 */
  objectFields: Record<string, readonly string[]>;
  /** 父字段名到终止局部搜索的兄弟字段名列表。 */
  boundaryFields?: Record<string, readonly string[]>;
  /** 是否对语法合法但字段错层级的 JSON 启用白名单恢复；默认关闭。 */
  recoverMisnestedStrictJson?: boolean;
  /** 允许从严格 JSON 深层对象提升到根级的字段白名单。 */
  rootFields?: readonly string[];
}

/** 嵌套对象恢复结果，warnings 用于公共解析 debug。 */
export interface NestedObjectRecoveryResult {
  /** 按原始层级恢复出的父对象。 */
  data: Record<string, Record<string, unknown>>;
  /** 恢复过程中产生的诊断信息。 */
  warnings: string[];
}

const isObjectRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * 在对象子树中查找第一个具名字段，调用方负责先检查正确层级。
 * @param input 当前搜索的对象子树。
 * @param fieldName 允许恢复的稳定字段名。
 */
const findNestedField = (
  input: Record<string, unknown>,
  fieldName: string
): unknown => {
  for (const value of Object.values(input)) {
    if (!isObjectRecord(value)) {
      continue;
    }
    if (Object.hasOwn(value, fieldName)) {
      return value[fieldName];
    }
    const nested = findNestedField(value, fieldName);
    if (nested !== undefined) {
      return nested;
    }
  }
  return undefined;
};

/**
 * 从语法合法但层级错误的 JSON 中恢复调用方声明的字段，不覆盖正确层级数据。
 * @param input 已通过 JSON.parse 的根对象。
 * @param config 允许恢复的父对象、子字段和根字段白名单。
 */
export const recoverMisnestedStrictObject = (
  input: Record<string, unknown>,
  config: NestedObjectRecoveryConfig
): { data: Record<string, unknown>; warnings: string[] } => {
  const data: Record<string, unknown> = {};
  const warnings: string[] = [];

  for (const [parentField, childFields] of Object.entries(
    config.objectFields
  )) {
    const parent = input[parentField];
    if (!isObjectRecord(parent)) {
      continue;
    }
    const recoveredParent: Record<string, unknown> = {};
    for (const childField of childFields) {
      if (Object.hasOwn(parent, childField)) {
        continue;
      }
      const recovered = findNestedField(parent, childField);
      if (isObjectRecord(recovered)) {
        recoveredParent[childField] = recovered;
      }
    }
    const recoveredCount = Object.keys(recoveredParent).length;
    if (recoveredCount > 0) {
      data[parentField] = recoveredParent;
      warnings.push(
        `Recovered misnested strict object field "${parentField}" with ${recoveredCount} child fields`
      );
    }
  }

  for (const rootField of config.rootFields ?? []) {
    if (Object.hasOwn(input, rootField)) {
      continue;
    }
    const recovered = findNestedField(input, rootField);
    if (recovered !== undefined) {
      data[rootField] = recovered;
      warnings.push(`Recovered misnested strict root field "${rootField}"`);
    }
  }

  return { data, warnings };
};

/**
 * 从指定左花括号开始提取完整对象文本。
 * @param text 模型返回的原始文本。
 * @param objectStart 对象左花括号的字符位置。
 */
const extractBalancedObject = (
  text: string,
  objectStart: number,
  beforeIndex = text.length
): string | null => {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = objectStart; index < beforeIndex; index += 1) {
    const char = text[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\' && inString) {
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
      continue;
    }
    if (char !== '}') {
      continue;
    }
    depth -= 1;
    if (depth === 0) {
      return text.slice(objectStart, index + 1);
    }
  }

  return null;
};

/**
 * 只补齐局部片段缺少的右花括号，不修复字符串或字段内容。
 * @param text 从子对象起点到下一个兄弟字段之前的文本。
 */
const closeTruncatedObject = (text: string): string | null => {
  const trimmed = text.trim().replace(/,\s*$/u, '');
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (const char of trimmed) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\' && inString) {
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
    }
  }

  if (inString || depth <= 0) {
    return null;
  }
  return `${trimmed}${'}'.repeat(depth)}`;
};

const parseObjectText = (
  text: string | null
): Record<string, unknown> | null => {
  if (!text) {
    return null;
  }
  try {
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

/**
 * 恢复配置声明的具名嵌套对象；无法独立严格解析的子字段会被忽略。
 * @param text 模型返回的畸形 JSON 文本。
 * @param config 允许恢复的父字段与子字段白名单。
 */
export const recoverNestedObjects = (
  text: string,
  config: NestedObjectRecoveryConfig
): NestedObjectRecoveryResult => {
  const data: Record<string, Record<string, unknown>> = {};
  const warnings: string[] = [];

  for (const [parentField, childFields] of Object.entries(
    config.objectFields
  )) {
    const parentStart = findMalformedJsonObjectStart(text, parentField, 0);
    if (parentStart === null) {
      continue;
    }
    const boundaryIndexes = (config.boundaryFields?.[parentField] ?? [])
      .map(field => findMalformedJsonFieldToken(text, field, parentStart + 1))
      .filter((index): index is number => index !== null);
    const boundaryIndex =
      boundaryIndexes.length > 0 ? Math.min(...boundaryIndexes) : text.length;
    const recoveredParent: Record<string, unknown> = {};

    for (const childField of childFields) {
      const childStart = findMalformedJsonObjectStart(
        text,
        childField,
        parentStart + 1,
        boundaryIndex
      );
      if (childStart === null) {
        continue;
      }
      const siblingIndexes = childFields
        .filter(field => field !== childField)
        .map(field =>
          findMalformedJsonFieldToken(
            text,
            field,
            childStart + 1,
            boundaryIndex
          )
        )
        .filter((index): index is number => index !== null);
      const childBoundary =
        siblingIndexes.length > 0
          ? Math.min(boundaryIndex, ...siblingIndexes)
          : boundaryIndex;
      const balancedText = extractBalancedObject(
        text,
        childStart,
        childBoundary
      );
      const locallyClosedText = balancedText
        ? null
        : closeTruncatedObject(text.slice(childStart, childBoundary));
      const parsed = parseObjectText(balancedText ?? locallyClosedText);
      if (parsed) {
        recoveredParent[childField] = parsed;
      }
    }

    const recoveredCount = Object.keys(recoveredParent).length;
    if (recoveredCount === 0) {
      continue;
    }
    data[parentField] = recoveredParent;
    warnings.push(
      `Recovered nested object field "${parentField}" with ${recoveredCount} child fields`
    );
  }

  const recoveredStrings = recoverNestedStrings(text, config);
  for (const [parentField, stringFields] of Object.entries(
    recoveredStrings.data
  )) {
    data[parentField] = {
      ...(data[parentField] ?? {}),
      ...stringFields,
    };
  }
  warnings.push(...recoveredStrings.warnings);

  return { data, warnings };
};
