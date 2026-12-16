// 结构化 AI 输出的 JSON 前缀恢复器，只保留已经完成并可验证的值。

/** 结构化 JSON 前缀恢复的声明式边界。 */
export type PartialJsonRecoveryOptions = {
  /** 中文：允许在 EOF 时保留已完成直接字段的对象路径。 */
  allowPartialObjectPaths?: readonly string[];
  /** 中文：允许在 EOF 时保留已完成数组项的数组路径。 */
  allowPartialArrayPaths?: readonly string[];
};

/** JSON 前缀恢复后的安全对象和诊断信息。 */
export type PartialJsonRecoveryResult = {
  /** 中文：仅包含完整值或声明允许保留的部分容器。 */
  payload: Record<string, unknown>;
  /** 中文：已经完整解析并保留的字段路径。 */
  recoveredPaths: string[];
  /** 中文：因值未完成而主动丢弃的字段路径。 */
  discardedPaths: string[];
};

type PrefixValueKind = 'object' | 'array' | 'scalar';

/** JSON 前缀中的单个值；complete 区分合法闭合值与 EOF 前缀。 */
type PrefixValue = {
  /** 中文：已解析出的安全值，不包含未完成的标量值。 */
  value: unknown;
  /** 中文：当前值是否遇到了对应的闭合符号。 */
  complete: boolean;
  /** 中文：当前值是否包含至少一个可展示内容。 */
  hasMeaningfulContent: boolean;
  /** 中文：当前值的 JSON 类型。 */
  kind: PrefixValueKind;
  /** 中文：当前值结束或停止扫描的位置。 */
  nextIndex: number;
};

const isMeaningfulValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return true;
};

const skipWhitespace = (text: string, index: number): number => {
  let nextIndex = index;
  while (nextIndex < text.length && /\s/u.test(text[nextIndex] ?? '')) {
    nextIndex += 1;
  }
  return nextIndex;
};

const isValueDelimiter = (char: string | undefined): boolean =>
  char === undefined || /[\s,}\]]/u.test(char);

/** 用精确路径声明允许范围，避免把任意畸形嵌套对象当作有效结果。 */
class JsonPrefixReader {
  private readonly recoveredPaths: string[] = [];

  private readonly discardedPaths: string[] = [];

  constructor(
    /** 中文：Provider 返回的原始文本，可能在任意嵌套层级 EOF。 */
    private readonly text: string,
    /** 中文：当前任务允许恢复的容器路径。 */
    private readonly options: PartialJsonRecoveryOptions
  ) {}

  readRoot(): PrefixValue | null {
    const objectStart = this.text.indexOf('{');
    if (objectStart < 0) return null;
    return this.readObject(objectStart, '', true);
  }

  getDiagnostics(): Pick<
    PartialJsonRecoveryResult,
    'recoveredPaths' | 'discardedPaths'
  > {
    return {
      recoveredPaths: [...this.recoveredPaths],
      discardedPaths: [...this.discardedPaths],
    };
  }

  private readValue(
    /** 中文：当前值的起始位置。 */
    startIndex: number,
    /** 中文：当前值的字段路径。 */
    path: string
  ): PrefixValue | null {
    const index = skipWhitespace(this.text, startIndex);
    const char = this.text[index];
    if (char === '{') {
      return this.readObject(index, path, this.canKeepPartialObject(path));
    }
    if (char === '[') {
      return this.readArray(index, path);
    }
    if (char === '"') {
      return this.readString(index);
    }
    return this.readPrimitive(index);
  }

  private readString(startIndex: number): PrefixValue | null {
    let escaped = false;
    for (let index = startIndex + 1; index < this.text.length; index += 1) {
      const char = this.text[index];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === '\\') {
        escaped = true;
        continue;
      }
      if (char !== '"') continue;
      try {
        const value = JSON.parse(
          this.text.slice(startIndex, index + 1)
        ) as string;
        return {
          value,
          complete: true,
          hasMeaningfulContent: isMeaningfulValue(value),
          kind: 'scalar',
          nextIndex: index + 1,
        };
      } catch {
        return null;
      }
    }
    return null;
  }

  private readPrimitive(startIndex: number): PrefixValue | null {
    const rest = this.text.slice(startIndex);
    const literal = ['true', 'false', 'null'].find(candidate =>
      rest.startsWith(candidate)
    );
    const numberMatch = rest.match(
      /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u
    );
    const token = literal ?? numberMatch?.[0];
    if (!token) return null;
    const nextIndex = startIndex + token.length;
    if (!isValueDelimiter(this.text[nextIndex])) return null;
    const value = literal
      ? literal === 'true'
        ? true
        : literal === 'false'
          ? false
          : null
      : Number(token);
    return {
      value,
      complete: true,
      hasMeaningfulContent: isMeaningfulValue(value),
      kind: 'scalar',
      nextIndex,
    };
  }

  private readObject(
    /** 中文：当前对象左花括号位置。 */
    startIndex: number,
    /** 中文：当前对象字段路径；根对象为空字符串。 */
    path: string,
    /** 中文：是否允许当前对象在 EOF 时保留已完成直接字段。 */
    allowPartialObject: boolean
  ): PrefixValue {
    const data: Record<string, unknown> = {};
    let index = startIndex + 1;
    let hasMeaningfulContent = false;

    while (index < this.text.length) {
      index = skipWhitespace(this.text, index);
      if (this.text[index] === '}') {
        return {
          value: data,
          complete: true,
          hasMeaningfulContent,
          kind: 'object',
          nextIndex: index + 1,
        };
      }
      if (this.text[index] !== '"') {
        return this.partialObject(data, hasMeaningfulContent, allowPartialObject);
      }

      const key = this.readString(index);
      if (!key?.complete || typeof key.value !== 'string') {
        return this.partialObject(data, hasMeaningfulContent, allowPartialObject);
      }
      index = skipWhitespace(this.text, key.nextIndex);
      if (this.text[index] !== ':') {
        return this.partialObject(data, hasMeaningfulContent, allowPartialObject);
      }

      const childPath = path ? `${path}.${key.value}` : key.value;
      const value = this.readValue(index + 1, childPath);
      if (!value) {
        this.discard(childPath);
        return this.partialObject(data, hasMeaningfulContent, allowPartialObject);
      }

      if (!value.complete) {
        if (this.canKeepPartialValue(childPath, value) && value.hasMeaningfulContent) {
          data[key.value] = value.value;
          hasMeaningfulContent = true;
        } else {
          this.discard(childPath);
        }
        return this.partialObject(data, hasMeaningfulContent, allowPartialObject);
      }

      data[key.value] = value.value;
      hasMeaningfulContent ||= value.hasMeaningfulContent;
      this.recoveredPaths.push(childPath);
      index = skipWhitespace(this.text, value.nextIndex);
      if (this.text[index] === ',') {
        index += 1;
        continue;
      }
      if (this.text[index] === '}') {
        return {
          value: data,
          complete: true,
          hasMeaningfulContent,
          kind: 'object',
          nextIndex: index + 1,
        };
      }
      return this.partialObject(data, hasMeaningfulContent, allowPartialObject);
    }

    return this.partialObject(data, hasMeaningfulContent, allowPartialObject);
  }

  private partialObject(
    /** 中文：当前对象中已安全完成的字段。 */
    data: Record<string, unknown>,
    /** 中文：当前对象是否至少含一个可展示值。 */
    hasMeaningfulContent: boolean,
    /** 中文：当前对象是否是允许返回的部分对象。 */
    allowPartialObject: boolean
  ): PrefixValue {
    return {
      value: data,
      complete: false,
      hasMeaningfulContent: allowPartialObject && hasMeaningfulContent,
      kind: 'object',
      nextIndex: this.text.length,
    };
  }

  private readArray(startIndex: number, path: string): PrefixValue {
    const values: unknown[] = [];
    let index = startIndex + 1;

    while (index < this.text.length) {
      index = skipWhitespace(this.text, index);
      if (this.text[index] === ']') {
        return {
          value: values,
          complete: true,
          hasMeaningfulContent: values.length > 0,
          kind: 'array',
          nextIndex: index + 1,
        };
      }

      const itemPath = `${path}[${values.length}]`;
      const value = this.readValue(index, itemPath);
      if (!value || !value.complete) {
        this.discard(itemPath);
        return {
          value: values,
          complete: false,
          hasMeaningfulContent: values.length > 0,
          kind: 'array',
          nextIndex: this.text.length,
        };
      }
      values.push(value.value);
      this.recoveredPaths.push(itemPath);
      index = skipWhitespace(this.text, value.nextIndex);
      if (this.text[index] === ',') {
        index += 1;
        continue;
      }
      if (this.text[index] === ']') {
        return {
          value: values,
          complete: true,
          hasMeaningfulContent: values.length > 0,
          kind: 'array',
          nextIndex: index + 1,
        };
      }
      return {
        value: values,
        complete: false,
        hasMeaningfulContent: values.length > 0,
        kind: 'array',
        nextIndex: this.text.length,
      };
    }

    return {
      value: values,
      complete: false,
      hasMeaningfulContent: values.length > 0,
      kind: 'array',
      nextIndex: this.text.length,
    };
  }

  private canKeepPartialValue(path: string, value: PrefixValue): boolean {
    if (value.kind === 'object') {
      return this.canKeepPartialObject(path);
    }
    if (value.kind === 'array') {
      return this.canKeepPartialArray(path);
    }
    return false;
  }

  private canKeepPartialObject(path: string): boolean {
    return this.options.allowPartialObjectPaths?.includes(path) ?? false;
  }

  private canKeepPartialArray(path: string): boolean {
    if (this.options.allowPartialArrayPaths?.includes(path)) {
      return true;
    }
    return (
      this.options.allowPartialObjectPaths?.some(parent =>
        path.startsWith(`${parent}.`)
      ) ?? false
    );
  }

  private discard(path: string): void {
    if (!this.discardedPaths.includes(path)) {
      this.discardedPaths.push(path);
    }
  }
}

/** 从截断 JSON 恢复安全的根对象；完整 JSON 交给正常解析器处理。 */
export const recoverPartialJsonObject = (
  /** 中文：Provider 中止前累计的原始 JSON 文本。 */
  rawText: string,
  /** 中文：当前任务允许恢复的字段容器边界。 */
  options: PartialJsonRecoveryOptions = {}
): PartialJsonRecoveryResult | null => {
  const reader = new JsonPrefixReader(rawText, options);
  const root = reader.readRoot();
  if (!root || root.complete || !root.hasMeaningfulContent) {
    return null;
  }
  const payload = root.value as Record<string, unknown>;
  if (Object.keys(payload).length === 0) {
    return null;
  }
  return {
    payload,
    ...reader.getDiagnostics(),
  };
};
