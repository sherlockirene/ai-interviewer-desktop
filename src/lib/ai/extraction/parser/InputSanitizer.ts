import type { SanitizeConfig, SanitizedResult } from './types';

const hasUnclosedJsonStructure = (
  /** 已完成基础引号和逗号修复的待解析 JSON 文本。 */
  json: string
): boolean => {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (const char of json) {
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
    if (inString) continue;
    if (char === '{' || char === '[') {
      stack.push(char);
      continue;
    }
    if (char === '}' || char === ']') {
      const expected = char === '}' ? '{' : '[';
      if (stack.pop() !== expected) return true;
    }
  }

  return inString || stack.length > 0;
};

export class InputSanitizer {
  private defaultConfig: SanitizeConfig = {
    mergeDuplicateKeys: 'merge',
    removeBom: true,
    rejectUnclosedStructure: false,
    fixQuotes: true,
    removeTrailingCommas: true,
  };

  sanitize(input: unknown, config?: Partial<SanitizeConfig>): SanitizedResult {
    const mergedConfig = { ...this.defaultConfig, ...config };
    const warnings: string[] = [];

    let jsonString: string;

    if (typeof input === 'string') {
      jsonString = input;
    } else if (typeof input === 'object' && input !== null) {
      return { data: input as Record<string, unknown>, warnings };
    } else {
      throw new Error('Input must be a string or object');
    }

    // Remove BOM
    if (mergedConfig.removeBom) {
      jsonString = jsonString.replace(/^\uFEFF/, '');
    }

    // Fix quotes and trailing commas before parsing
    if (mergedConfig.fixQuotes) {
      jsonString = this.fixQuotes(jsonString);
    }

    if (mergedConfig.removeTrailingCommas) {
      jsonString = this.removeTrailingCommas(jsonString);
    }

    // 不让正则键值提取把截断嵌套字段错误提升到根对象；任务级恢复器负责安全恢复。
    if (
      mergedConfig.rejectUnclosedStructure &&
      hasUnclosedJsonStructure(jsonString)
    ) {
      return {
        data: {},
        warnings: ['Incomplete JSON structure ignored by sanitizer'],
      };
    }

    // Parse with duplicate key handling
    // Note: Uses regex-based parsing for duplicate key detection. Falls back to
    // standard JSON.parse if no keys detected. For complex malformed JSON, may
    // need to use a dedicated JSON parser library.
    const data = this.parseWithDuplicateKeys(jsonString, mergedConfig.mergeDuplicateKeys, warnings);

    return { data, warnings };
  }

  /**
   * Replace single quotes with double quotes.
   * WARNING: This replaces ALL single quotes, which may corrupt strings containing
   * apostrophes (e.g., "don't", "O'Connor"). This is a known limitation.
   * Works for the intended use case (malformed JSON from AI), but may cause issues
   * with content containing apostrophes.
   */
  private fixQuotes(json: string): string {
    return json.replace(/'/g, '"');
  }

  private removeTrailingCommas(json: string): string {
    // Remove trailing commas before } or ]
    return json.replace(/,\s*([}\]])/g, '$1');
  }

  private parseWithDuplicateKeys(
    json: string,
    strategy: 'merge' | 'first' | 'last',
    warnings: string[]
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};

    // Simple regex-based parser for duplicate key detection
    const keyValuePattern = /"([^"]+)"\s*:\s*({|[\[]|"[^"]*"|-?\d+(?:\.\d+)?|true|false|null)/g;
    let match: RegExpExecArray | null = keyValuePattern.exec(json);
    const seenKeys = new Set<string>();

    while (match !== null) {
      const key = match[1];
      const valueStart = match[2];

      // Find the full value (handle nested objects/arrays)
      const value = this.extractValue(json, match.index + match[0].length - valueStart.length, valueStart);

      if (seenKeys.has(key)) {
        const actionMessage = strategy === 'merge'
          ? 'merged into array'
          : `using ${strategy} value`;
        warnings.push(`Duplicate key "${key}" found, ${actionMessage}`);

        if (strategy === 'merge') {
          const existing = result[key];
          if (Array.isArray(existing)) {
            existing.push(value);
          } else {
            result[key] = [existing, value];
          }
        } else if (strategy === 'last') {
          result[key] = value;
        }
        // 'first' strategy: keep existing value
      } else {
        seenKeys.add(key);
        result[key] = value;
      }

      match = keyValuePattern.exec(json);
    }

    // If no keys found with regex, try standard JSON.parse as fallback
    if (Object.keys(result).length === 0) {
      try {
        return JSON.parse(json) as Record<string, unknown>;
      } catch {
        throw new Error('Failed to parse JSON');
      }
    }

    return result;
  }

  private extractValue(json: string, startPos: number, valueStart: string): unknown {
    const firstChar = valueStart[0];

    if (firstChar === '{') {
      return this.extractObject(json, startPos);
    }
    if (firstChar === '[') {
      return this.extractArray(json, startPos);
    }
    if (firstChar === '"') {
      // String value - valueStart is the full string including quotes (e.g., "value")
      // startPos is the position of the opening quote
      const endQuote = json.indexOf('"', startPos + 1);
      if (endQuote === -1) return null;
      return json.slice(startPos + 1, endQuote);
    }

    // Number, boolean, or null
    const match = json.slice(startPos).match(/^-?\d+(?:\.\d+)?|true|false|null/);
    if (match) {
      const value = match[0];
      if (value === 'true') return true;
      if (value === 'false') return false;
      if (value === 'null') return null;
      return Number.parseFloat(value);
    }
    return null;
  }

  private extractObject(json: string, startPos: number): Record<string, unknown> {
    let depth = 1;
    let pos = startPos + 1;
    while (pos < json.length && depth > 0) {
      if (json[pos] === '{') depth++;
      else if (json[pos] === '}') depth--;
      pos++;
    }
    const objStr = json.slice(startPos, pos);
    try {
      return JSON.parse(objStr);
    } catch {
      return {};
    }
  }

  private extractArray(json: string, startPos: number): unknown[] {
    let depth = 1;
    let pos = startPos + 1;
    while (pos < json.length && depth > 0) {
      if (json[pos] === '[') depth++;
      else if (json[pos] === ']') depth--;
      pos++;
    }
    const arrStr = json.slice(startPos, pos);
    try {
      return JSON.parse(arrStr);
    } catch {
      return [];
    }
  }
}
