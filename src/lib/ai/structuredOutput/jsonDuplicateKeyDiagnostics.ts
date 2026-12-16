// 合法 JSON 重复键诊断；只提供可选契约保护，不改变默认解析语义。

/** 单个重复 JSON 字段的位置及其所属根字段。 */
export interface DuplicateJsonKeyDiagnostic {
  /** 使用点号表达的完整字段路径。 */
  path: string;
  /** 重复字段所属的顶层字段。 */
  rootField: string;
}

type ScannerState = {
  /** 当前扫描偏移。 */
  index: number;
  /** 已发现的重复字段。 */
  duplicates: DuplicateJsonKeyDiagnostic[];
};

const skipWhitespace = (text: string, state: ScannerState): void => {
  while (/\s/u.test(text[state.index] ?? '')) state.index += 1;
};

const readJsonString = (text: string, state: ScannerState): string => {
  const start = state.index;
  if (text[state.index] !== '"') throw new Error('json_string_expected');
  state.index += 1;
  let escaped = false;
  while (state.index < text.length) {
    const char = text[state.index];
    state.index += 1;
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (char === '"') {
      return JSON.parse(text.slice(start, state.index)) as string;
    }
  }
  throw new Error('json_string_unclosed');
};

const scanJsonValue = (
  /** 待扫描的合法 JSON 文本。 */ text: string,
  /** 共享扫描位置与诊断结果。 */ state: ScannerState,
  /** 当前值的父级路径。 */ path: string[]
): void => {
  skipWhitespace(text, state);
  const char = text[state.index];
  if (char === '{') {
    state.index += 1;
    const seenKeys = new Set<string>();
    skipWhitespace(text, state);
    while (text[state.index] !== '}') {
      const key = readJsonString(text, state);
      skipWhitespace(text, state);
      if (text[state.index] !== ':') throw new Error('json_colon_expected');
      state.index += 1;
      const keyPath = [...path, key];
      if (seenKeys.has(key)) {
        state.duplicates.push({
          path: keyPath.join('.'),
          rootField: keyPath[0] ?? key,
        });
      } else {
        seenKeys.add(key);
      }
      scanJsonValue(text, state, keyPath);
      skipWhitespace(text, state);
      if (text[state.index] === ',') {
        state.index += 1;
        skipWhitespace(text, state);
        continue;
      }
      if (text[state.index] !== '}') throw new Error('json_object_unclosed');
    }
    state.index += 1;
    return;
  }
  if (char === '[') {
    state.index += 1;
    let itemIndex = 0;
    skipWhitespace(text, state);
    while (text[state.index] !== ']') {
      scanJsonValue(text, state, [...path, `[${itemIndex}]`]);
      itemIndex += 1;
      skipWhitespace(text, state);
      if (text[state.index] === ',') {
        state.index += 1;
        skipWhitespace(text, state);
        continue;
      }
      if (text[state.index] !== ']') throw new Error('json_array_unclosed');
    }
    state.index += 1;
    return;
  }
  if (char === '"') {
    readJsonString(text, state);
    return;
  }
  const primitive = text
    .slice(state.index)
    .match(/^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/u)?.[0];
  if (!primitive) throw new Error('json_value_expected');
  state.index += primitive.length;
};

/**
 * 扫描首个合法 JSON 值中的同级重复键；畸形输入交回既有恢复链处理。
 * @param text 供应商返回的原始文本或已抽取 JSON 文本。
 */
export const findDuplicateJsonKeys = (
  text: string
): DuplicateJsonKeyDiagnostic[] => {
  const objectStart = text.indexOf('{');
  if (objectStart < 0) return [];
  const state: ScannerState = { duplicates: [], index: objectStart };
  try {
    scanJsonValue(text, state, []);
    return state.duplicates;
  } catch {
    return [];
  }
};
