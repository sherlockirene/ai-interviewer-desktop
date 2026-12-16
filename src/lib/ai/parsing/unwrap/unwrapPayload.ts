/** AI 上下文任务共用的递归结果解包辅助函数。 */

type UnwrapMode = 'resume' | 'job';

export type UnwrapPayloadOptions = {
  /** 当前上下文任务的解包目标，只允许简历或岗位。 */
  mode: UnwrapMode;
  /** 最大递归层数，用于防止异常结果无限展开。 */
  maxDepth?: number;
};

export type UnwrapPayloadResult = {
  /** 解包后交给任务解释器的结果对象。 */
  data: unknown;
  /** 实际递归展开的层数。 */
  depth: number;
  /** 记录每一层命中的包装字段。 */
  path: string[];
  /** 是否因达到深度或循环引用而提前停止。 */
  truncated: boolean;
};

const DEFAULT_MAX_DEPTH = 8;
/** 上下文任务允许识别的通用包装字段优先级。 */
const BASE_WRAPPER_PRIORITY = ['extractedInfo', 'payload', 'data'] as const;

const isObjectRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getWrapperPriority = (
  /** 当前上下文任务的解包目标。 */
  mode: UnwrapMode
): readonly string[] => {
  if (mode === 'resume') {
    return [...BASE_WRAPPER_PRIORITY, 'resume', 'job'];
  }
  return [...BASE_WRAPPER_PRIORITY, 'job', 'resume'];
};

const findSingleChildObjectKey = (
  record: Record<string, unknown>
): string | null => {
  const entries = Object.entries(record);
  if (entries.length !== 1) {
    return null;
  }

  const [key, value] = entries[0] ?? [];
  if (!key || !isObjectRecord(value)) {
    return null;
  }
  return key;
};

const unwrapRecursive = (
  /** 当前递归层待处理的结果。 */
  current: unknown,
  /** 已补齐默认值的解包参数。 */
  options: Required<UnwrapPayloadOptions>,
  /** 当前递归深度。 */
  depth: number,
  /** 当前结果已经经过的包装字段路径。 */
  path: string[],
  /** 已访问对象集合，用于检测循环引用。 */
  seen: Set<Record<string, unknown>>
): UnwrapPayloadResult => {
  if (!isObjectRecord(current)) {
    return {
      data: current,
      depth,
      path,
      truncated: false,
    };
  }

  seen.add(current);

  if (depth >= options.maxDepth) {
    return {
      data: current,
      depth,
      path,
      truncated: true,
    };
  }

  for (const key of getWrapperPriority(options.mode)) {
    if (!(key in current)) {
      continue;
    }

    const candidate = current[key];
    if (isObjectRecord(candidate)) {
      if (seen.has(candidate)) {
        return {
          data: current,
          depth,
          path,
          truncated: true,
        };
      }
      return unwrapRecursive(
        candidate,
        options,
        depth + 1,
        [...path, key],
        seen
      );
    }

    return {
      data: candidate,
      depth: depth + 1,
      path: [...path, key],
      truncated: false,
    };
  }

  const fallbackKey = findSingleChildObjectKey(current);
  if (fallbackKey) {
    const fallbackValue = current[fallbackKey];
    if (isObjectRecord(fallbackValue)) {
      if (seen.has(fallbackValue)) {
        return {
          data: current,
          depth,
          path,
          truncated: true,
        };
      }
      return unwrapRecursive(
        fallbackValue,
        options,
        depth + 1,
        [...path, fallbackKey],
        seen
      );
    }
  }

  return {
    data: current,
    depth,
    path,
    truncated: false,
  };
};

/** 递归展开常见结果包装层，并提供深度与循环引用保护。 */
export const unwrapPayload = (
  /** Provider 返回且尚未进入任务解释器的原始对象。 */
  input: unknown,
  /** 当前上下文任务的解包规则。 */
  options: UnwrapPayloadOptions
): UnwrapPayloadResult =>
  unwrapRecursive(
    input,
    {
      mode: options.mode,
      maxDepth: options.maxDepth ?? DEFAULT_MAX_DEPTH,
    },
    0,
    [],
    new Set<Record<string, unknown>>()
  );
