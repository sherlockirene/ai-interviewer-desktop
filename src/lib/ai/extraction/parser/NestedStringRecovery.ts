// 畸形 JSON 的声明式字符串恢复器，只处理调用方明确允许的字段。

import {
  findMalformedJsonFieldToken,
  findMalformedJsonObjectStart,
} from './MalformedJsonFieldScanner';

/** 具名父对象中的字符串字段恢复配置。 */
export interface NestedStringRecoveryConfig {
  /** 父字段名到允许局部解包恢复的字符串字段名列表。 */
  stringFields?: Record<string, readonly string[]>;
  /** 父字段名到终止局部搜索的兄弟字段名列表。 */
  boundaryFields?: Record<string, readonly string[]>;
}

/** 声明式字符串字段恢复结果。 */
export interface NestedStringRecoveryResult {
  /** 按目标父字段组织的字符串字段。 */
  data: Record<string, Record<string, string>>;
  /** 恢复过程中产生的诊断信息。 */
  warnings: string[];
}

const isStructuralTerminator = (text: string, fromIndex: number): boolean => {
  let index = fromIndex;
  while (/\s/u.test(text[index] ?? '')) {
    index += 1;
  }
  return index >= text.length || /[,}\]]/u.test(text[index] ?? '');
};

const decodeStringContent = (content: string): string | null => {
  try {
    return JSON.parse(`"${content}"`) as string;
  } catch {
    return null;
  }
};

/**
 * 提取单个声明字符串，弯引号只有紧邻结构终止符时才可结束字符串。
 * @param text 模型返回的原始文本。
 * @param fieldName 允许恢复的字符串字段名。
 * @param fromIndex 父对象的局部搜索起点。
 * @param beforeIndex 父对象的局部搜索终点。
 */
const extractStringField = (
  text: string,
  fieldName: string,
  fromIndex: number,
  beforeIndex: number
): string | null => {
  const fieldIndex = findMalformedJsonFieldToken(
    text,
    fieldName,
    fromIndex,
    beforeIndex
  );
  if (fieldIndex === null) {
    return null;
  }
  let valueStart = fieldIndex + fieldName.length + 2;
  while (/\s/u.test(text[valueStart] ?? '')) {
    valueStart += 1;
  }
  valueStart += 1;
  while (/\s/u.test(text[valueStart] ?? '')) {
    valueStart += 1;
  }
  if (text[valueStart] !== '"') {
    return null;
  }

  let escaped = false;
  for (let index = valueStart + 1; index < beforeIndex; index += 1) {
    const char = text[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (
      (char === '"' || char === '”') &&
      isStructuralTerminator(text, index + 1)
    ) {
      return decodeStringContent(text.slice(valueStart + 1, index));
    }
  }
  return null;
};

/**
 * 从错层级包装中恢复调用方声明的字符串字段。
 * @param text 模型返回的畸形 JSON 文本。
 * @param config 字符串字段与局部边界白名单。
 */
export const recoverNestedStrings = (
  text: string,
  config: NestedStringRecoveryConfig
): NestedStringRecoveryResult => {
  const data: Record<string, Record<string, string>> = {};
  const warnings: string[] = [];

  for (const [parentField, stringFields] of Object.entries(
    config.stringFields ?? {}
  )) {
    const parentStart = findMalformedJsonObjectStart(text, parentField, 0);
    if (parentStart === null) {
      continue;
    }
    const boundaries = (config.boundaryFields?.[parentField] ?? [])
      .map(field => findMalformedJsonFieldToken(text, field, parentStart + 1))
      .filter((index): index is number => index !== null);
    const boundaryIndex =
      boundaries.length > 0 ? Math.min(...boundaries) : text.length;
    const recoveredParent: Record<string, string> = {};

    for (const field of stringFields) {
      const value = extractStringField(
        text,
        field,
        parentStart + 1,
        boundaryIndex
      );
      if (value !== null) {
        recoveredParent[field] = value;
      }
    }

    const recoveredCount = Object.keys(recoveredParent).length;
    if (recoveredCount > 0) {
      data[parentField] = recoveredParent;
      warnings.push(
        `Recovered nested string field "${parentField}" with ${recoveredCount} child fields`
      );
    }
  }
  return { data, warnings };
};
