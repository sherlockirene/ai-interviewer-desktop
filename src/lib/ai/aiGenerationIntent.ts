/** 中文：统一解析生成意图，供 Provider Adapter 生成最终协议请求。 */
import type { AiModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type {
  AiGenerationIntent,
  AiGenerationIntentResolutionMetadata,
  AiProviderRequest,
  AiRequestReasoning,
  AiSamplingOptions,
} from './types';

/**
 * 中文：生成参数诊断的安全摘要；只保留参数状态，不包含 Prompt、密钥或完整 Schema。
 */
export type AiGenerationIntentDiagnostics = {
  /** 中文：能力 Profile 的可信来源。 */
  capabilitySource: AiModelCapabilityProfile['capabilitySource'];
  /** 中文：业务请求表达的通用意图摘要。 */
  requested: Record<string, unknown>;
  /** 中文：Adapter 实际写入协议请求体的参数摘要。 */
  applied: Record<string, unknown>;
  /** 中文：因能力不支持或未知而省略的通用参数路径。 */
  omitted: string[];
  /** 中文：不阻断请求的能力告警。 */
  warnings: string[];
};

export type AiGenerationIntentResolution = {
  /** 中文：能力校验后实际允许交给 Adapter 的意图。 */
  effective: AiGenerationIntent;
  /** 中文：被能力 Profile 拒绝或无法确认而省略的公共字段路径。 */
  omitted: string[];
  /** 中文：不阻断请求的能力诊断。 */
  warnings: string[];
  /** 中文：业务必需能力不满足时的出站前错误。 */
  error?: {
    code: 'capability_unavailable';
    parameter: string;
    message: string;
  };
};

/** 中文：创建跨执行层和 Provider 层一致的能力错误，避免各 Provider 自己拼错误对象。 */
export const createAiGenerationCapabilityError = (
  /** 中文：能力 Resolver 返回的必需能力错误。 */
  error: NonNullable<AiGenerationIntentResolution['error']>
): Error => {
  const capabilityError = new Error(error.message);
  capabilityError.name = error.code;
  Object.assign(capabilityError, {
    code: error.code,
    parameter: error.parameter,
    ...(error.parameter === 'resourcePolicy.maxOutputTokens'
      ? { reason: 'generation_limit_unsupported' }
      : {}),
  });
  return capabilityError;
};

/**
 * 中文：从统一 Provider 请求提取公共生成意图。
 * 只复制公共字段，协议字段仍然留在 Provider Adapter 边界内。
 */
export const extractAiGenerationIntent = (
  /** 中文：已经完成任务组装、尚未进入 Provider 协议层的请求。 */
  request: Pick<
    AiProviderRequest,
    'reasoning' | 'sampling' | 'resourcePolicy' | 'outputJsonSchema'
  >
): AiGenerationIntent => ({
  ...(request.reasoning ? { reasoning: request.reasoning } : {}),
  ...(request.sampling ? { sampling: request.sampling } : {}),
  ...(request.resourcePolicy ? { resourcePolicy: request.resourcePolicy } : {}),
  ...(request.outputJsonSchema
    ? { outputJsonSchema: request.outputJsonSchema }
    : {}),
});

const summarizeReasoning = (
  reasoning: AiRequestReasoning | undefined
): Record<string, unknown> | undefined => {
  if (!reasoning) {
    return undefined;
  }
  return {
    enabled: reasoning.enabled,
    ...(reasoning.effort ? { effort: reasoning.effort } : {}),
    ...(reasoning.budgetTokens !== undefined
      ? { budgetTokens: reasoning.budgetTokens }
      : {}),
  };
};

const summarizeIntent = (
  intent: AiGenerationIntent
): Record<string, unknown> => ({
  ...(summarizeReasoning(intent.reasoning)
    ? { reasoning: summarizeReasoning(intent.reasoning) }
    : {}),
  ...(intent.sampling
    ? {
        sampling: {
          ...(intent.sampling.temperature !== undefined
            ? { temperature: intent.sampling.temperature }
            : {}),
          ...(intent.sampling.topP !== undefined
            ? { topP: intent.sampling.topP }
            : {}),
          ...(intent.sampling.stop
            ? { stopCount: intent.sampling.stop.length }
            : {}),
        },
      }
    : {}),
  ...(intent.resourcePolicy
    ? { resourcePolicy: { ...intent.resourcePolicy } }
    : {}),
  ...(intent.outputJsonSchema
    ? { output: { structuredSchemaRequested: true } }
    : {}),
});

const summarizeProtocolValue = (key: string, value: unknown): unknown => {
  if (key === 'stop' && Array.isArray(value)) {
    return { count: value.length };
  }
  if (key === 'response_format' && value && typeof value === 'object') {
    const type = (value as { type?: unknown }).type;
    return typeof type === 'string' ? { type } : { present: true };
  }
  if (key === 'format' && value && typeof value === 'object') {
    return { type: 'json_schema' };
  }
  if (key === 'thinking' && value && typeof value === 'object') {
    const type = (value as { type?: unknown }).type;
    return typeof type === 'string' ? { type } : { present: true };
  }
  return value;
};

const summarizeProtocolBody = (
  body: Record<string, unknown>
): Record<string, unknown> => {
  const allowedKeys = [
    'temperature',
    'top_p',
    'topP',
    'stop',
    'max_tokens',
    'max_completion_tokens',
    'thinking',
    'reasoning_effort',
    'thinking_budget',
    'enable_thinking',
    'think',
    'response_format',
    'format',
  ];
  const options = body.options;
  // 中文：Ollama 仅摘要实际额度字段，不展开供应商 options 的任意内容。
  const safeOptions = Object.fromEntries(
    ['num_predict', 'num_ctx'].flatMap(key => {
      const value =
        options && typeof options === 'object'
          ? (options as Record<string, unknown>)[key]
          : undefined;
      return typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value > 0
        ? [[key, value]]
        : [];
    })
  );
  return {
    ...Object.fromEntries(
      allowedKeys.flatMap(key =>
        Object.prototype.hasOwnProperty.call(body, key)
          ? [[key, summarizeProtocolValue(key, body[key])]]
          : []
      )
    ),
    ...(Object.keys(safeOptions).length ? { options: safeOptions } : {}),
  };
};

/**
 * 中文：把通用意图、能力裁剪结果和最终协议字段合并为安全 Debug 摘要。
 * 该函数不读取设置、不发请求，也不保留消息正文。
 */
export const buildAiGenerationIntentDiagnostics = (input: {
  /** 中文：本次请求最初收到的通用生成意图。 */
  requested: AiGenerationIntent;
  /** 中文：能力 Resolver 产出的有效意图和省略原因。 */
  resolution: AiGenerationIntentResolution;
  /** 中文：Adapter 最终生成的协议请求体。 */
  providerRequestBody: Record<string, unknown>;
  /** 中文：当前模型能力信息来源。 */
  capabilitySource: AiModelCapabilityProfile['capabilitySource'];
}): AiGenerationIntentDiagnostics => ({
  capabilitySource: input.capabilitySource,
  requested: summarizeIntent(input.requested),
  applied: summarizeProtocolBody(input.providerRequestBody),
  omitted: [...input.resolution.omitted],
  warnings: [...input.resolution.warnings],
});

const omitOptionalField = (
  omitted: string[],
  warnings: string[],
  field: string
): void => {
  omitted.push(field);
  warnings.push(`capability_${field.replaceAll('.', '_')}_omitted`);
};

/** 中文：记录数值参数越过模型能力范围，但不阻断可选参数请求。 */
const omitOutOfRangeField = (
  /** 中文：被省略的通用参数路径。 */
  omitted: string[],
  /** 中文：本次能力诊断告警列表。 */
  warnings: string[],
  /** 中文：被省略的通用参数路径。 */
  field: string
): void => {
  omitted.push(field);
  warnings.push(`capability_${field.replaceAll('.', '_')}_out_of_range`);
};

/** 中文：只允许有限数值，并按模型声明的上下界校验。 */
const isWithinCapabilityRange = (
  /** 中文：用户请求的数值。 */
  value: number,
  /** 中文：模型声明的最小值。 */
  min?: number,
  /** 中文：模型声明的最大值。 */
  max?: number
): boolean =>
  Number.isFinite(value) &&
  (min === undefined || value >= min) &&
  (max === undefined || value <= max);

const resolveReasoning = (
  input: AiRequestReasoning,
  profile: AiModelCapabilityProfile,
  omitted: string[],
  warnings: string[]
): AiRequestReasoning | undefined => {
  if (
    profile.reasoning.state === 'unsupported' ||
    profile.reasoning.state === 'unknown'
  ) {
    omitOptionalField(omitted, warnings, 'reasoning');
    if (input.effort !== undefined) {
      omitOptionalField(omitted, warnings, 'reasoning.effort');
    }
    if (input.budgetTokens !== undefined) {
      omitOptionalField(omitted, warnings, 'reasoning.budgetTokens');
    }
    return undefined;
  }

  const enabled =
    profile.reasoning.state === 'fixed'
      ? (profile.reasoning.defaultEnabled ?? input.enabled)
      : input.enabled;
  const result: AiRequestReasoning = { enabled };

  // 中文：关闭思考仍保留用户偏好，但协议只能携带关闭开关。
  if (!enabled) {
    if (input.effort !== undefined)
      omitOptionalField(omitted, warnings, 'reasoning.effort');
    if (input.budgetTokens !== undefined)
      omitOptionalField(omitted, warnings, 'reasoning.budgetTokens');
    return result;
  }

  if (input.effort !== undefined) {
    if (!profile.reasoning.efforts?.includes(input.effort)) {
      omitOptionalField(omitted, warnings, 'reasoning.effort');
    } else if (
      profile.reasoning.state !== 'fixed' ||
      (enabled && profile.reasoning.efforts?.includes(input.effort))
    ) {
      result.effort = input.effort;
    } else {
      omitOptionalField(omitted, warnings, 'reasoning.effort');
    }
  }

  if (input.budgetTokens !== undefined) {
    const maxBudgetTokens = profile.reasoning.maxBudgetTokens;
    if (
      !Number.isSafeInteger(input.budgetTokens) ||
      input.budgetTokens <= 0 ||
      (maxBudgetTokens !== undefined && input.budgetTokens > maxBudgetTokens)
    ) {
      omitOutOfRangeField(omitted, warnings, 'reasoning.budgetTokens');
    } else if (profile.reasoning.state !== 'fixed') {
      result.budgetTokens = input.budgetTokens;
    } else {
      omitOptionalField(omitted, warnings, 'reasoning.budgetTokens');
    }
  }

  // 中文：历史配置同时指定互斥参数时保留已确认有效的强度，省略预算并记录诊断。
  // 在资源分配前收口，Adapter 不再暗中改变公共层计算的有效意图。
  if (result.effort !== undefined && result.budgetTokens !== undefined &&
    profile.constraints.some(constraint => constraint.when === 'reasoning.effort' &&
      constraint.incompatibleWith.includes('reasoning.budgetTokens'))) {
    const { budgetTokens: _removed, ...withoutBudget } = result;
    omitted.push('reasoning.budgetTokens');
    warnings.push('reasoning.budgetTokens conflicts with reasoning.effort');
    return withoutBudget;
  }

  return result;
};

const resolveSampling = (
  input: AiSamplingOptions,
  profile: AiModelCapabilityProfile,
  omitted: string[],
  warnings: string[]
): AiSamplingOptions | undefined => {
  const result: AiSamplingOptions = {};

  if (input.temperature !== undefined) {
    if (profile.generation.temperature.state === 'supported') {
      if (
        isWithinCapabilityRange(
          input.temperature,
          profile.generation.temperature.min,
          profile.generation.temperature.max
        )
      ) {
        result.temperature = input.temperature;
      } else {
        omitOutOfRangeField(omitted, warnings, 'sampling.temperature');
      }
    } else {
      omitOptionalField(omitted, warnings, 'sampling.temperature');
    }
  }
  if (input.topP !== undefined) {
    if (profile.generation.topP.state === 'supported') {
      if (
        isWithinCapabilityRange(
          input.topP,
          profile.generation.topP.min,
          profile.generation.topP.max
        )
      ) {
        result.topP = input.topP;
      } else {
        omitOutOfRangeField(omitted, warnings, 'sampling.topP');
      }
    } else {
      omitOptionalField(omitted, warnings, 'sampling.topP');
    }
  }
  if (input.stop !== undefined) {
    if (profile.generation.stop.state === 'supported') {
      result.stop = [...input.stop];
    } else {
      omitOptionalField(omitted, warnings, 'sampling.stop');
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
};

/**
 * 中文：根据当前冻结的 Provider + Model 能力解析公共生成意图。
 * 不发请求、不切换 Route；可选能力省略，业务必需能力返回 error。
 */
export const resolveAiGenerationIntent = (input: {
  /** 中文：业务任务或设置层声明的通用意图。 */
  intent: AiGenerationIntent;
  /** 中文：当前冻结 Route 对应的模型能力。 */
  capabilityProfile: AiModelCapabilityProfile;
  /** 中文：结构化输出是业务硬约束时设为 true。 */
  requireStructuredOutput?: boolean;
}): AiGenerationIntentResolution => {
  const omitted: string[] = [];
  const warnings: string[] = [];
  const effective: AiGenerationIntent = {
    ...(input.intent.resourcePolicy
      ? { resourcePolicy: { ...input.intent.resourcePolicy } }
      : {}),
    ...(input.intent.outputJsonSchema
      ? { outputJsonSchema: input.intent.outputJsonSchema }
      : {}),
  };

  if (input.intent.reasoning) {
    const reasoning = resolveReasoning(
      input.intent.reasoning,
      input.capabilityProfile,
      omitted,
      warnings
    );
    if (reasoning) {
      effective.reasoning = reasoning;
    }
  }

  if (input.intent.sampling) {
    const sampling = resolveSampling(
      input.intent.sampling,
      input.capabilityProfile,
      omitted,
      warnings
    );
    if (sampling) {
      effective.sampling = sampling;
    }
  }

  const structuredOutputRequired = Boolean(
    input.requireStructuredOutput && input.intent.outputJsonSchema
  );
  const structuredOutputUnavailable =
    input.capabilityProfile.output.structuredOutput !== 'supported';
  let error =
    structuredOutputRequired && structuredOutputUnavailable
      ? {
          code: 'capability_unavailable' as const,
          parameter: 'outputJsonSchema',
          message: `Model ${input.capabilityProfile.model} cannot guarantee structured output.`,
        }
      : undefined;

  if (error) {
    effective.outputJsonSchema = undefined;
  }

  const policy = effective.resourcePolicy;
  if (policy?.generationLimitScope === 'total') {
    const total = policy.maxOutputTokens;
    const support = input.capabilityProfile.output.generationLimit ?? 'unknown';
    // 中文：缺省思考由模型决定，不能为了执行上限擅自关闭未知思考能力。
    const thinking =
      effective.reasoning?.enabled ??
      input.capabilityProfile.reasoning.defaultEnabled;
    const canUseAnswerLimit = support === 'answer' && thinking === false;
    const validTotal =
      typeof total === 'number' && Number.isInteger(total) && total > 0;
    if (
      !validTotal ||
      support === 'unknown' ||
      (support === 'answer' && !canUseAnswerLimit) ||
      (support === 'separate' && thinking === undefined) ||
      (support === 'separate' && thinking && total < 2)
    ) {
      error = {
        code: 'capability_unavailable',
        parameter: 'resourcePolicy.maxOutputTokens',
        message: `Model ${input.capabilityProfile.model} cannot enforce the requested total generation limit.`,
      };
    } else if (support === 'separate' || canUseAnswerLimit) {
      // 中文：分离型协议统一分配额度；至少留一个 token 给正文。
      const reasoningBudget = thinking
        ? Math.min(
            effective.reasoning?.budgetTokens ??
              // 中文：已分配的正文额度是公共层派生值，重复预检保留原分配，不再次减半。
              (policy.maxAnswerTokens !== undefined &&
              Number.isInteger(policy.maxAnswerTokens) &&
              policy.maxAnswerTokens > 0 &&
              policy.maxAnswerTokens < total
                ? total - policy.maxAnswerTokens
                : Math.floor(total / 2)),
            input.capabilityProfile.reasoning.maxBudgetTokens ??
              Number.POSITIVE_INFINITY,
            total - 1
          )
        : 0;
      if (thinking)
        effective.reasoning = {
          ...effective.reasoning,
          enabled: true,
          budgetTokens: reasoningBudget,
        };
      policy.maxAnswerTokens = Math.min(
        total - reasoningBudget,
        thinking
          ? (input.capabilityProfile.reasoning.maxOutputTokens ??
              Number.POSITIVE_INFINITY)
          : Number.POSITIVE_INFINITY
      );
      policy.maxOutputTokens = reasoningBudget + policy.maxAnswerTokens;
    }
  }

  return { effective, omitted, warnings, ...(error ? { error } : {}) };
};

/**
 * 中文：读取 Provider 请求的统一生成意图。
 * 业务执行链已经完成预检时直接使用冻结结果；Provider 被单独调用时才执行防守性解析。
 */
export const resolveAiProviderGenerationIntent = (input: {
  /** 中文：进入 Provider 边界的请求，可能已携带核心预检结果。 */
  request: Pick<
    AiProviderRequest,
    | 'reasoning'
    | 'sampling'
    | 'resourcePolicy'
    | 'outputJsonSchema'
    | 'resolvedGenerationIntent'
    | 'generationIntentDiagnostics'
  >;
  /** 中文：当前 Provider + Model 的能力快照。 */
  capabilityProfile: AiModelCapabilityProfile;
  /** 中文：结构化输出是否属于本次业务硬约束。 */
  requireStructuredOutput?: boolean;
}): {
  /** 中文：保留预检前的原始通用意图，用于脱敏诊断。 */
  requested: AiGenerationIntent;
  /** 中文：实际交给协议 Adapter 的有效意图和诊断。 */
  resolution: AiGenerationIntentResolution;
} => {
  const requested = extractAiGenerationIntent(input.request);
  if (input.request.resolvedGenerationIntent) {
    const diagnostics: AiGenerationIntentResolutionMetadata = input.request
      .generationIntentDiagnostics ?? { omitted: [], warnings: [] };
    return {
      requested,
      resolution: {
        effective: input.request.resolvedGenerationIntent,
        omitted: [...diagnostics.omitted],
        warnings: [...diagnostics.warnings],
      },
    };
  }
  const resolution = resolveAiGenerationIntent({
    intent: requested,
    capabilityProfile: input.capabilityProfile,
    requireStructuredOutput: input.requireStructuredOutput,
  });
  return { requested, resolution };
};
