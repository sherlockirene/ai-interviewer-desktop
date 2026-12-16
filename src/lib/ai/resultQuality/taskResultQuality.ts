// AI 任务结果的语义清洗与核心完整度评估纯函数。

import type {
  EvaluateTaskResultQualityInput,
  MeaningfulContentOptions,
  MeaningfulContentResult,
  RejectedContentPath,
  TaskQualityRequirement,
  TaskResultQuality,
} from './taskResultQualityTypes';

export type {
  EvaluateTaskResultQualityInput,
  MeaningfulContentOptions,
  MeaningfulContentResult,
  RejectedContentPath,
  RejectedContentReason,
  TaskQualityGroupPolicy,
  TaskQualityGroupResult,
  TaskQualityRequirement,
  TaskResultQuality,
  TaskResultQualityPolicy,
} from './taskResultQualityTypes';

const joinObjectPath = (basePath: string, key: string): string =>
  basePath ? `${basePath}.${key}` : key;

const joinArrayPath = (basePath: string, index: number): string =>
  `${basePath}[${index}]`;

const sanitizeValue = (
  /** 当前递归节点的原始值。 */ value: unknown,
  /** 当前递归节点的字段路径。 */ path: string,
  /** 当前任务的占位文案规则。 */ options: MeaningfulContentOptions,
  /** 累积最终保留的叶子字段路径。 */ acceptedPaths: string[],
  /** 累积被清洗器丢弃的字段诊断。 */ rejectedPaths: RejectedContentPath[]
): unknown => {
  if (value === null || value === undefined) {
    rejectedPaths.push({ path, reason: 'nullish' });
    return undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      rejectedPaths.push({ path, reason: 'empty_string' });
      return undefined;
    }
    if (options.isPlaceholder?.(trimmed, path)) {
      rejectedPaths.push({ path, reason: 'placeholder' });
      return undefined;
    }
    acceptedPaths.push(path);
    return trimmed;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      rejectedPaths.push({ path, reason: 'non_finite_number' });
      return undefined;
    }
    acceptedPaths.push(path);
    return value;
  }
  if (typeof value === 'boolean') {
    acceptedPaths.push(path);
    return value;
  }
  if (Array.isArray(value)) {
    const sanitizedItems = value.flatMap((item, index) => {
      const next = sanitizeValue(
        item,
        joinArrayPath(path, index),
        options,
        acceptedPaths,
        rejectedPaths
      );
      return next === undefined ? [] : [next];
    });
    if (sanitizedItems.length === 0) {
      rejectedPaths.push({ path, reason: 'empty_array' });
      return undefined;
    }
    return sanitizedItems;
  }
  if (typeof value === 'object') {
    const sanitized = Object.fromEntries(
      Object.entries(value).flatMap(([key, item]) => {
        const next = sanitizeValue(
          item,
          joinObjectPath(path, key),
          options,
          acceptedPaths,
          rejectedPaths
        );
        return next === undefined ? [] : [[key, next]];
      })
    );
    if (Object.keys(sanitized).length === 0) {
      rejectedPaths.push({ path, reason: 'empty_object' });
      return undefined;
    }
    return sanitized;
  }
  acceptedPaths.push(path);
  return value;
};

/** 递归删除确定无效的值，并保留字段级接受与拒绝诊断。 */
export const sanitizeMeaningfulContent = <TValue = unknown>(
  /** 待清洗的任意 JSON 兼容业务值。 */ value: TValue,
  /** 当前任务可选的占位文案规则。 */ options: MeaningfulContentOptions = {}
): MeaningfulContentResult<TValue> => {
  const acceptedPaths: string[] = [];
  const rejectedPaths: RejectedContentPath[] = [];
  const sanitized = sanitizeValue(
    value,
    '',
    options,
    acceptedPaths,
    rejectedPaths
  );
  return {
    ...(sanitized === undefined ? {} : { value: sanitized as TValue }),
    acceptedPaths,
    rejectedPaths,
  };
};

const resolvePathValues = (
  /** 当前路径解析节点。 */ value: unknown,
  /** 尚未解析的字段路径片段。 */ segments: string[]
): unknown[] => {
  if (segments.length === 0) {
    return [value];
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return [];
  }
  const [segment, ...rest] = segments;
  const isArraySegment = segment.endsWith('[]');
  const key = isArraySegment ? segment.slice(0, -2) : segment;
  const next = (value as Record<string, unknown>)[key];
  if (!isArraySegment) {
    return resolvePathValues(next, rest);
  }
  if (!Array.isArray(next)) {
    return [];
  }
  return next.flatMap(item => resolvePathValues(item, rest));
};

const isMeaningfulValue = (value: unknown): boolean =>
  sanitizeMeaningfulContent(value).value !== undefined;

const isRecordValue = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isMeaningfulRequirementValue = (
  /** 已清洗后的候选字段值。 */ value: unknown
): boolean => {
  // 质量路径必须落到有效值；对象数组需要通过明确的稳定子字段满足要求。
  if (isRecordValue(value)) return false;
  return isMeaningfulValue(value);
};

const requirementIsSatisfied = (
  /** 已完成语义清洗的领域字段。 */ data: Record<string, unknown>,
  /** 当前需要判断的稳定业务要求。 */ requirement: TaskQualityRequirement
): boolean =>
  requirement.paths.some(path =>
    resolvePathValues(data, path.split('.')).some(isMeaningfulRequirementValue)
  );

const normalizeAcceptedPath = (path: string): string =>
  path.replace(/\[\d+\]/gu, '[]');

const policyCoversAcceptedPath = (
  /** 清洗后有效叶子字段的实际路径。 */ acceptedPath: string,
  /** 质量契约中声明的兼容字段路径。 */ policyPath: string
): boolean => {
  const normalized = normalizeAcceptedPath(acceptedPath);
  return normalized === policyPath;
};

/** 根据稳定业务分组评估清洗后结果，不修改数据也不触发失败。 */
export const evaluateTaskResultQuality = (
  /** 已清洗数据、附加可见内容和质量契约。 */
  input: EvaluateTaskResultQualityInput
): TaskResultQuality => {
  const sanitizedData = sanitizeMeaningfulContent(input.data);
  const data = (sanitizedData.value ?? {}) as Record<string, unknown>;
  const groups = input.policy.groups.map(group => {
    const totalWeight = group.requirements.reduce(
      (sum, requirement) => sum + (requirement.weight ?? 1),
      0
    );
    const satisfied = group.requirements.filter(requirement =>
      requirementIsSatisfied(data, requirement)
    );
    const satisfiedWeight = satisfied.reduce(
      (sum, requirement) => sum + (requirement.weight ?? 1),
      0
    );
    const satisfiedIds = new Set(satisfied.map(requirement => requirement.id));
    return {
      id: group.id,
      label: group.label,
      percentage:
        totalWeight === 0
          ? 0
          : Math.round((satisfiedWeight / totalWeight) * 100),
      satisfiedRequirementIds: satisfied.map(requirement => requirement.id),
      missingRequirementIds: group.requirements.flatMap(requirement =>
        satisfiedIds.has(requirement.id) ? [] : [requirement.id]
      ),
    };
  });
  const totalGroupWeight = input.policy.groups.reduce(
    (sum, group) => sum + group.weight,
    0
  );
  const coveredWeight = groups.reduce((sum, result, index) => {
    const groupWeight = input.policy.groups[index]?.weight ?? 0;
    return sum + groupWeight * (result.percentage / 100);
  }, 0);
  const corePercentage =
    totalGroupWeight === 0
      ? 0
      : Math.round((coveredWeight / totalGroupWeight) * 100);
  const hasData = sanitizedData.acceptedPaths.length > 0;
  const hasAdditionalDisplayContent = (
    input.additionalDisplayContent ?? []
  ).some(isMeaningfulValue);
  const hasDisplayContent = hasData || hasAdditionalDisplayContent;
  const policyPaths = input.policy.groups.flatMap(group =>
    group.requirements.flatMap(requirement => requirement.paths)
  );
  const extensionPaths = sanitizedData.acceptedPaths.filter(
    acceptedPath =>
      !policyPaths.some(policyPath =>
        policyCoversAcceptedPath(acceptedPath, policyPath)
      )
  );

  return {
    contractVersion: input.policy.version,
    state: !hasDisplayContent
      ? 'empty'
      : corePercentage === 100
        ? 'complete'
        : 'partial',
    corePercentage,
    groups,
    acceptedPaths: sanitizedData.acceptedPaths,
    extensionPaths,
  };
};
