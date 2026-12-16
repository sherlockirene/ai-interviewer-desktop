// 问答 TaskSpec 的流式字段投影；Provider 只返回原始文本增量。
import type {
  AiAnswerDelta,
  AiAnswerField,
  AiAnswerFieldPhase,
  AiAnswerFieldStatusPatch,
} from '../../types';

type ParsedStringField = {
  /** 中文注释：原始流中是否已经出现该字符串字段。 */
  exists: boolean;
  /** 中文注释：字符串字段是否已经闭合完成。 */
  complete: boolean;
  /** 中文注释：当前可安全展示的字符串内容。 */
  value: string;
};

type ParsedArrayField = {
  /** 中文注释：原始流中是否已经出现该数组字段。 */
  exists: boolean;
  /** 中文注释：数组字段是否已经闭合完成。 */
  complete: boolean;
  /** 中文注释：当前已经解析出的字符串元素。 */
  values: string[];
};

type FieldValueStart = {
  /** 中文注释：字段值在累计原始文本中的起始位置。 */
  start: number;
};

const FIELD_KEYS: AiAnswerField[] = ['summary', 'keyPoints', 'explanation'];

/** 中文注释：问答流当前已经投影出的字段快照。 */
export type StructuredStreamSnapshot = {
  /** 中文注释：答案摘要。 */
  summary: string;
  /** 中文注释：答案关键点。 */
  keyPoints: string[];
  /** 中文注释：答案解释。 */
  explanation: string;
  /** 中文注释：Provider 当前累计的 reasoning 文本。 */
  reasoning?: string;
  /** 中文注释：各问答字段的流式完成状态。 */
  fieldStatus: Record<AiAnswerField, AiAnswerFieldPhase>;
};

export const createInitialStructuredStreamSnapshot =
  (): StructuredStreamSnapshot => ({
    summary: '',
    keyPoints: [],
    explanation: '',
    fieldStatus: {
      summary: 'pending',
      keyPoints: 'pending',
      explanation: 'pending',
    },
  });

export const buildStructuredStreamDelta = (
  /** 中文注释：Provider 已累计的原始 JSON 文本。 */
  rawText: string,
  /** 中文注释：上一次已经投影给 UI 的问答字段快照。 */
  previous: StructuredStreamSnapshot,
  /** 中文注释：Provider 已累计的 reasoning 文本。 */
  reasoning?: string
): { delta: AiAnswerDelta; next: StructuredStreamSnapshot } | null => {
  const parsed = parseStructuredPayload(rawText);
  const next: StructuredStreamSnapshot = {
    summary: parsed.summary ?? previous.summary,
    keyPoints: parsed.keyPoints ?? previous.keyPoints,
    explanation: parsed.explanation ?? previous.explanation,
    reasoning: reasoning ?? previous.reasoning,
    fieldStatus: {
      summary: parsed.fieldStatus.summary ?? previous.fieldStatus.summary,
      keyPoints: parsed.fieldStatus.keyPoints ?? previous.fieldStatus.keyPoints,
      explanation:
        parsed.fieldStatus.explanation ?? previous.fieldStatus.explanation,
    },
  };
  if (!hasSnapshotChanged(previous, next)) {
    return null;
  }
  return {
    delta: {
      summary: next.summary,
      keyPoints: next.keyPoints,
      explanation: next.explanation,
      fieldStatus: next.fieldStatus,
      ...(previous.reasoning !== next.reasoning && next.reasoning
        ? { reasoning: next.reasoning }
        : {}),
    },
    next,
  };
};

/** 中文注释：创建只属于问答 TaskSpec 的原始文本流投影器。 */
export const createStructuredStreamDeltaProjector = () => {
  let rawText = '';
  let snapshot = createInitialStructuredStreamSnapshot();

  return {
    append(
      /** 中文注释：本次 Provider 返回的原始文本增量。 */
      chunkText: string,
      /** 中文注释：本次 Provider 返回的 reasoning 累计值。 */
      reasoning?: string
    ): AiAnswerDelta | null {
      rawText += chunkText;
      const structured = buildStructuredStreamDelta(
        rawText,
        snapshot,
        reasoning
      );
      if (!structured) {
        return null;
      }
      snapshot = structured.next;
      return structured.delta;
    },
    getRawText(): string {
      return rawText;
    },
  };
};

const hasSnapshotChanged = (
  /** 中文注释：上一次的问答流快照。 */
  previous: StructuredStreamSnapshot,
  /** 中文注释：本次待发布的问答流快照。 */
  next: StructuredStreamSnapshot
): boolean => {
  if (
    previous.summary !== next.summary ||
    previous.explanation !== next.explanation ||
    previous.reasoning !== next.reasoning ||
    !sameStringArray(previous.keyPoints, next.keyPoints)
  ) {
    return true;
  }
  for (const key of FIELD_KEYS) {
    if (previous.fieldStatus[key] !== next.fieldStatus[key]) {
      return true;
    }
  }
  return false;
};

const parseStructuredPayload = (
  /** 中文注释：当前累计的、可能尚未闭合的 JSON 文本。 */
  rawText: string
): {
  summary?: string;
  keyPoints?: string[];
  explanation?: string;
  fieldStatus: AiAnswerFieldStatusPatch;
} => {
  const full = parseFullJson(rawText);
  if (full) {
    return full;
  }
  const summaryField = parseJsonStringField(rawText, 'summary');
  const keyPointsField = parseJsonStringArrayField(rawText, 'keyPoints');
  const explanationField = parseJsonStringField(rawText, 'explanation');
  return {
    ...(summaryField.exists ? { summary: summaryField.value } : {}),
    ...(keyPointsField.exists ? { keyPoints: keyPointsField.values } : {}),
    ...(explanationField.exists ? { explanation: explanationField.value } : {}),
    fieldStatus: {
      ...(summaryField.exists
        ? { summary: summaryField.complete ? 'done' : 'streaming' }
        : {}),
      ...(keyPointsField.exists
        ? { keyPoints: keyPointsField.complete ? 'done' : 'streaming' }
        : {}),
      ...(explanationField.exists
        ? { explanation: explanationField.complete ? 'done' : 'streaming' }
        : {}),
    },
  };
};

const parseFullJson = (
  /** 中文注释：尝试完整解析的累计 JSON 文本。 */
  rawText: string
):
  | {
      summary?: string;
      keyPoints?: string[];
      explanation?: string;
      fieldStatus: AiAnswerFieldStatusPatch;
    }
  | null => {
  const trimmed = rawText.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return null;
  }
  try {
    const payload = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    if (!payload || typeof payload !== 'object') {
      return null;
    }
    const object = payload as Record<string, unknown>;
    const summary = typeof object.summary === 'string' ? object.summary : undefined;
    const keyPoints = Array.isArray(object.keyPoints)
      ? object.keyPoints.filter((value): value is string => typeof value === 'string')
      : undefined;
    const explanation =
      typeof object.explanation === 'string' ? object.explanation : undefined;
    const fieldStatus: AiAnswerFieldStatusPatch = {
      ...(summary !== undefined ? { summary: 'done' } : {}),
      ...(keyPoints !== undefined ? { keyPoints: 'done' } : {}),
      ...(explanation !== undefined ? { explanation: 'done' } : {}),
    };
    return {
      ...(summary !== undefined ? { summary } : {}),
      ...(keyPoints !== undefined ? { keyPoints } : {}),
      ...(explanation !== undefined ? { explanation } : {}),
      fieldStatus,
    };
  } catch (_error) {
    return null;
  }
};

const parseJsonStringField = (
  /** 中文注释：当前累计的 JSON 文本。 */
  rawText: string,
  /** 中文注释：需要投影的字符串字段名。 */
  fieldName: 'summary' | 'explanation'
): ParsedStringField => {
  const match = findTopLevelFieldValueStart(rawText, fieldName);
  if (!match || rawText[match.start] !== '"') {
    return { exists: false, complete: false, value: '' };
  }
  return scanJsonStringValue(rawText, match.start);
};

const parseJsonStringArrayField = (
  /** 中文注释：当前累计的 JSON 文本。 */
  rawText: string,
  /** 中文注释：需要投影的字符串数组字段名。 */
  fieldName: 'keyPoints'
): ParsedArrayField => {
  const match = findTopLevelFieldValueStart(rawText, fieldName);
  if (!match || rawText[match.start] !== '[') {
    return { exists: false, complete: false, values: [] };
  }
  return scanJsonStringArrayValue(rawText, match.start);
};

const findTopLevelFieldValueStart = (
  /** 中文注释：当前累计的 JSON 文本。 */
  rawText: string,
  /** 中文注释：需要定位值起点的字段名。 */
  fieldName: string
): FieldValueStart | null => {
  const openIndex = rawText.indexOf('{');
  if (openIndex < 0) {
    return null;
  }
  let index = openIndex;
  let depth = 0;
  while (index < rawText.length) {
    const char = rawText[index];
    if (char === '{') {
      depth += 1;
      index += 1;
      continue;
    }
    if (char === '}') {
      depth -= 1;
      if (depth <= 0) {
        return null;
      }
      index += 1;
      continue;
    }
    if (depth !== 1) {
      index += 1;
      continue;
    }
    if (char !== '"') {
      index += 1;
      continue;
    }
    const parsedKey = scanJsonStringValue(rawText, index);
    if (!parsedKey.complete) {
      return null;
    }
    const keyEnd = findStringEnd(rawText, index);
    if (keyEnd < 0) {
      return null;
    }
    index = skipWhitespace(rawText, keyEnd + 1);
    if (rawText[index] !== ':') {
      index += 1;
      continue;
    }
    index = skipWhitespace(rawText, index + 1);
    if (parsedKey.value === fieldName) {
      return { start: index };
    }
    index = skipJsonValue(rawText, index);
  }
  return null;
};

const scanJsonStringValue = (
  /** 中文注释：当前字符串值的开引号位置。 */
  rawText: string,
  /** 中文注释：需要扫描的字符串开引号位置。 */
  quoteStart: number
): ParsedStringField => {
  if (rawText[quoteStart] !== '"') {
    return { exists: false, complete: false, value: '' };
  }
  let index = quoteStart + 1;
  let escaped = false;
  let buffer = '';
  while (index < rawText.length) {
    const char = rawText[index];
    if (!escaped && char === '"') {
      return { exists: true, complete: true, value: decodeJsonString(buffer) };
    }
    if (!escaped && char === '\\') {
      escaped = true;
      buffer += char;
      index += 1;
      continue;
    }
    escaped = false;
    buffer += char;
    index += 1;
  }
  return {
    exists: true,
    complete: false,
    value: decodePartialJsonString(buffer),
  };
};

const scanJsonStringArrayValue = (
  /** 中文注释：当前数组值的开方括号位置。 */
  rawText: string,
  /** 中文注释：需要扫描的数组开方括号位置。 */
  arrayStart: number
): ParsedArrayField => {
  let index = arrayStart + 1;
  let inString = false;
  let escaped = false;
  let current = '';
  const values: string[] = [];
  while (index < rawText.length) {
    const char = rawText[index];
    if (inString) {
      if (!escaped && char === '"') {
        values.push(decodeJsonString(current));
        current = '';
        inString = false;
        index += 1;
        continue;
      }
      if (!escaped && char === '\\') {
        escaped = true;
        current += char;
        index += 1;
        continue;
      }
      escaped = false;
      current += char;
      index += 1;
      continue;
    }
    if (char === '"') {
      inString = true;
      escaped = false;
      current = '';
      index += 1;
      continue;
    }
    if (char === ']') {
      return { exists: true, complete: true, values };
    }
    index += 1;
  }
  return { exists: true, complete: false, values };
};

const findStringEnd = (
  /** 中文注释：当前累计的 JSON 文本。 */
  rawText: string,
  /** 中文注释：字符串开引号位置。 */
  quoteStart: number
): number => {
  let index = quoteStart + 1;
  let escaped = false;
  while (index < rawText.length) {
    const char = rawText[index];
    if (!escaped && char === '"') {
      return index;
    }
    if (!escaped && char === '\\') {
      escaped = true;
      index += 1;
      continue;
    }
    escaped = false;
    index += 1;
  }
  return -1;
};

const skipJsonValue = (
  /** 中文注释：当前累计的 JSON 文本。 */
  rawText: string,
  /** 中文注释：待跳过值的起始位置。 */
  from: number
): number => {
  const start = skipWhitespace(rawText, from);
  if (start >= rawText.length) {
    return start;
  }
  const char = rawText[start];
  if (char === '"') {
    const end = findStringEnd(rawText, start);
    return end >= 0 ? end + 1 : rawText.length;
  }
  if (char === '[' || char === '{') {
    const close = char === '[' ? ']' : '}';
    let depth = 0;
    let index = start;
    let inString = false;
    let escaped = false;
    while (index < rawText.length) {
      const current = rawText[index];
      if (inString) {
        if (!escaped && current === '"') {
          inString = false;
          index += 1;
          continue;
        }
        if (!escaped && current === '\\') {
          escaped = true;
          index += 1;
          continue;
        }
        escaped = false;
        index += 1;
        continue;
      }
      if (current === '"') {
        inString = true;
        escaped = false;
        index += 1;
        continue;
      }
      if (current === char) {
        depth += 1;
        index += 1;
        continue;
      }
      if (current === close) {
        depth -= 1;
        index += 1;
        if (depth === 0) {
          return index;
        }
        continue;
      }
      index += 1;
    }
    return rawText.length;
  }
  let index = start;
  while (index < rawText.length && !/[\s,}]/.test(rawText[index])) {
    index += 1;
  }
  return index;
};

const skipWhitespace = (
  /** 中文注释：当前累计的 JSON 文本。 */
  rawText: string,
  /** 中文注释：开始跳过空白的位置。 */
  from: number
): number => {
  let index = from;
  while (index < rawText.length && /\s/.test(rawText[index])) {
    index += 1;
  }
  return index;
};

const decodeJsonString = (
  /** 中文注释：不含开闭引号的 JSON 字符串内容。 */
  raw: string
): string => {
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch (_error) {
    return decodePartialJsonString(raw);
  }
};

const decodePartialJsonString = (
  /** 中文注释：尚未闭合时允许展示的部分字符串内容。 */
  raw: string
): string => {
  const normalized = raw.endsWith('\\') ? raw.slice(0, -1) : raw;
  return normalized
    .replace(/\\\\/g, '\\')
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\r/g, '\r');
};

const sameStringArray = (
  /** 中文注释：待比较的第一个字符串数组。 */
  left: string[],
  /** 中文注释：待比较的第二个字符串数组。 */
  right: string[]
): boolean => {
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }
  return true;
};
