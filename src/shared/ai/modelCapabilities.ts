// Generic model capability helpers shared by renderer and provider adapters.
import type {
  AuthModelCapabilities,
  AuthModelCapability,
} from 'shared/auth/types';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import type {
  AiGenerationLimitSupport,
  AiStructuredOutputLevel,
} from 'shared/providers/types';

export {
  normalizeAiModelCapabilitiesBySource,
  resolveModelCapabilitiesForSource,
  replaceModelCapabilitiesForSource,
  mergeModelCapabilityForSource,
  mergeDiscoveredModelCapabilitiesForSource,
  normalizeModelCapabilityEndpoint,
} from './modelCapabilityCache';
export type {
  AiModelCapabilitiesBySource,
  AiModelCapabilitySource,
} from './modelCapabilityCache';
export type AiInputModality = 'text' | 'image';

/** 中文：模型能力在公共层的四种状态，unknown 不得默认当作支持。 */
export type AiCapabilitySupportState =
  | 'supported'
  | 'unsupported'
  | 'fixed'
  | 'unknown';

/** 中文：能力信息的可信来源，用于 UI 和 Debug 诊断。 */
export type AiCapabilitySource =
  | 'provider_metadata'
  | 'manifest'
  | 'adapter_rule'
  | 'unknown';

/** 中文：统一描述一个 Provider + Model 的可用能力。 */
export type AiModelCapabilityProfile = {
  /** 中文：冻结 Route 中的 Provider 标识。 */
  providerId: string;
  /** 中文：冻结 Route 中的模型标识。 */
  model: string;
  /** 中文：能力目录的来源。 */
  capabilitySource: AiCapabilitySource;
  /** 中文：可接收的输入模态；未知高级模态不加入列表。 */
  inputModalities: AiInputModality[];
  /** 中文：缺失模态声明保持未知，不把兼容用的 text 默认值当作不支持。 */
  imageInput: { state: 'supported' | 'unsupported' | 'unknown' };
  /** 中文：深度思考能力及其控制范围。 */
  reasoning: {
    /** 中文：模型思考能力线索与开关可控制性分别投影。 */
    available?: boolean;
    state: AiCapabilitySupportState;
    defaultEnabled?: boolean;
    efforts?: Array<'low' | 'medium' | 'high' | 'max'>;
    /** 中文：供应商声明的默认思考档位，供 Adapter 翻译开启意图；不改写用户偏好。 */
    defaultEffort?: 'low' | 'medium' | 'high' | 'max';
    maxBudgetTokens?: number;
    /** 中文：思考模式下仅正文的生成上限，不是思考与正文的合计上限。 */
    maxOutputTokens?: number;
  };
  /** 中文：公共生成参数能力。 */
  generation: {
    temperature: {
      state: AiCapabilitySupportState;
      min?: number;
      max?: number;
    };
    topP: {
      state: AiCapabilitySupportState;
      min?: number;
      max?: number;
    };
    stop: {
      state: AiCapabilitySupportState;
    };
  };
  /** 中文：结构化输出能力；unknown 不应直接发送协议字段。 */
  output: {
    /** 中文：合计生成上限的可执行范围；未知时不能无约束执行。 */
    generationLimit?: AiGenerationLimitSupport;
    structuredOutput: AiCapabilitySupportState;
    structuredOutputLevel?: AiStructuredOutputLevel;
  };
  /** 中文：模型声明的参数组合限制，公共协商层与 UI 共同使用。 */
  constraints: Array<{
    when: string;
    incompatibleWith: string[];
  }>;
};

export const normalizeModelCapabilityId = (model: string): string =>
  model.trim().toLowerCase();

const resolveModelCapability = (
  model: string | null | undefined,
  modelCapabilities?: AuthModelCapabilities
): AuthModelCapability | undefined => {
  if (!model) {
    return undefined;
  }
  const normalizedModel = normalizeModelCapabilityId(model);
  return modelCapabilities?.[model] ?? modelCapabilities?.[normalizedModel];
};

const toSupportState = (
  supported: boolean | undefined,
  fallback: AiCapabilitySupportState = 'unknown'
): AiCapabilitySupportState =>
  supported === true
    ? 'supported'
    : supported === false
      ? 'unsupported'
      : fallback;

const resolveReasoningState = (
  /** 中文：Provider 或模型元数据声明的 reasoning 能力。 */
  reasoning: NonNullable<AuthModelCapability['reasoning']>
): AiCapabilitySupportState =>
  reasoning.supported === false
    ? 'unsupported'
    : reasoning.control === 'fixed_on' || reasoning.control === 'fixed_off'
      ? 'fixed'
      : toSupportState(reasoning.supported);

const createUnknownGeneration = (): AiModelCapabilityProfile['generation'] => ({
  temperature: { state: 'unknown' },
  topP: { state: 'unknown' },
  stop: { state: 'unknown' },
});

/**
 * 中文：只保留随客户端发布且已验证过的精确模型覆盖。
 *
 * 运行时模型目录只有名称时，不能再用前缀、后缀或 `-vl` 等字符串规则猜测能力。
 * 新模型优先从服务端元数据获得能力；这里的覆盖只用于保护当前内置模型的既有行为。
 */
const VERIFIED_MODEL_CAPABILITY_OVERRIDES: Record<
  string,
  Record<
    string,
    Pick<
      AuthModelCapability,
      'inputModalities' | 'reasoning' | 'generationLimit'
    > & { constraints?: AiModelCapabilityProfile['constraints'] }
  >
> = {
  deepseek: {
    // 官方模型列表：Flash 支持图片，V4 Pro 为纯文本。
    'deepseek-flash': { inputModalities: ['text', 'image'] },
    'deepseek-v4-pro': { inputModalities: ['text'] },
  },
  aliyun: {
    // 中文：精确版本来自 DashScope 原生 API 文档，不推断未知快照或三方直供模型。
    'qwen3-8b': {
      generationLimit: 'separate',
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3.7-max': {
      generationLimit: 'total',
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3.8-max': {
      generationLimit: 'total',
      reasoning: {
        supported: true,
        defaultEnabled: true,
        efforts: ['low', 'medium', 'max'],
        defaultEffort: 'max',
      },
      constraints: [
        {
          when: 'reasoning.effort',
          incompatibleWith: ['reasoning.budgetTokens'],
        },
      ],
    },
    'qwen3.7-flash': {
      generationLimit: 'total',
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3.8-flash': {
      generationLimit: 'total',
      reasoning: {
        supported: true,
        defaultEnabled: true,
        efforts: ['low', 'medium', 'max'],
        defaultEffort: 'max',
      },
      constraints: [
        {
          when: 'reasoning.effort',
          incompatibleWith: ['reasoning.budgetTokens'],
        },
      ],
    },
    'qwen-vl-max': { inputModalities: ['text', 'image'] },
    'qwen-vl-plus': { inputModalities: ['text', 'image'] },
    'qwen3.7-plus': {
      generationLimit: 'total',
      inputModalities: ['text', 'image'],
    },
    'qwen3.5-plus': {
      generationLimit: 'total',
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3.5-flash': {
      generationLimit: 'total',
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3.6-plus': {
      generationLimit: 'total',
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3.6-flash': {
      generationLimit: 'total',
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: true },
    },
    // 中文：只登记官方明确列出的快照，不把任意日期后缀视为相同协议。
    'qwen3.6-flash-2026-04-16': {
      generationLimit: 'total',
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3-max': {
      generationLimit: 'separate',
      reasoning: { supported: true, defaultEnabled: false },
    },
    // 中文：官方 Qwen3 商业版支持 thinking_budget；max_tokens 仅限正文。
    'qwen-plus': {
      generationLimit: 'separate',
      reasoning: { supported: true, defaultEnabled: false },
    },
    'qwen-flash': {
      generationLimit: 'separate',
      reasoning: { supported: true, defaultEnabled: false },
    },
    'qwen-turbo': {
      generationLimit: 'separate',
      reasoning: { supported: true, defaultEnabled: false },
    },
    'qwen-flash-mock': {
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: false },
    },
    'qwen3.5-flash-mock': {
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3.5-plus-mock': {
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3-max-mock': {
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: false },
    },
  },
  'aliyun-mock': {
    'qwen-flash-mock': {
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: false },
    },
    'qwen3.5-flash-mock': {
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3.5-plus-mock': {
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: true },
    },
    'qwen3-max-mock': {
      inputModalities: ['text', 'image'],
      reasoning: { supported: true, defaultEnabled: false },
    },
  },
  ollama: {
    // 中文：Ollama 官方 gemma3:4b 明确支持图像；本机未发现能力时保留该契约。
    'gemma3:4b': { inputModalities: ['text', 'image'] },
  },
};

const resolveVerifiedModelCapability = (
  /** 中文：当前 Provider 标识。 */
  providerId: string,
  /** 中文：当前模型标识。 */
  model: string
):
  | (Pick<
      AuthModelCapability,
      'inputModalities' | 'reasoning' | 'generationLimit'
    > & { constraints?: AiModelCapabilityProfile['constraints'] })
  | undefined =>
  VERIFIED_MODEL_CAPABILITY_OVERRIDES[providerId]?.[
    normalizeModelCapabilityId(model)
  ];

/**
 * 中文：将模型元数据和 Provider Manifest 归一为同一份能力 Profile。
 * 该函数只解析能力，不发起探测请求，也不选择新的 Provider 或模型。
 */
export const resolveModelCapabilityProfile = (input: {
  /** 中文：当前冻结 Route 的 Provider。 */
  providerId: string;
  /** 中文：当前冻结 Route 的模型。 */
  model: string;
  /** 中文：服务端或 Provider 元数据返回的模型能力。 */
  modelCapabilities?: AuthModelCapabilities;
}): AiModelCapabilityProfile => {
  const model = input.model.trim();
  const modelCapability = resolveModelCapability(
    model,
    input.modelCapabilities
  );
  const manifest = resolveBuiltinAiProviderManifest(input.providerId);
  const verifiedModelCapability = resolveVerifiedModelCapability(
    input.providerId,
    model
  );
  const manifestDefaultModels = manifest?.runtimeDefaults.defaultModels ?? [];
  const manifestAppliesToModel = manifestDefaultModels.some(
    defaultModel =>
      normalizeModelCapabilityId(defaultModel) ===
      normalizeModelCapabilityId(model)
  );
  const manifestReasoning = manifestAppliesToModel
    ? manifest?.capabilityDefaults?.reasoning
    : undefined;
  const manifestModelReasoning = manifest?.modelCapabilityDefaults?.reasoning;
  const modelContractApplies =
    manifestModelReasoning?.scope === 'all_models' ||
    (manifestModelReasoning?.scope === 'default_models' &&
      manifestAppliesToModel);
  const modelContractReasoning = modelContractApplies
    ? manifestModelReasoning
    : undefined;
  const manifestStructuredOutput =
    manifest?.capabilityDefaults?.request?.structuredOutput;
  const builtinReasoning = verifiedModelCapability?.reasoning;
  const builtinInputModalities = verifiedModelCapability?.inputModalities;
  const inputModalities =
    modelCapability?.inputModalities ?? builtinInputModalities;
  const generation = createUnknownGeneration();

  if (modelCapability?.generation?.temperature) {
    generation.temperature = {
      state: toSupportState(modelCapability.generation.temperature.supported),
      ...(modelCapability.generation.temperature.min !== undefined
        ? { min: modelCapability.generation.temperature.min }
        : {}),
      ...(modelCapability.generation.temperature.max !== undefined
        ? { max: modelCapability.generation.temperature.max }
        : {}),
    };
  }
  if (modelCapability?.generation?.topP) {
    generation.topP = {
      state: toSupportState(modelCapability.generation.topP.supported),
      ...(modelCapability.generation.topP.min !== undefined
        ? { min: modelCapability.generation.topP.min }
        : {}),
      ...(modelCapability.generation.topP.max !== undefined
        ? { max: modelCapability.generation.topP.max }
        : {}),
    };
  }
  if (modelCapability?.generation?.stop) {
    generation.stop = {
      state: toSupportState(modelCapability.generation.stop.supported),
    };
  }

  const metadataReasoning = modelCapability?.reasoning;
  const fallbackReasoning: AuthModelCapability['reasoning'] | undefined =
    builtinReasoning ??
    (modelContractReasoning
      ? {
          supported: modelContractReasoning.supported,
          ...(modelContractReasoning.defaultEnabled !== undefined
            ? { defaultEnabled: modelContractReasoning.defaultEnabled }
            : {}),
          ...(modelContractReasoning.control
            ? { control: modelContractReasoning.control }
            : {}),
          ...(modelContractReasoning.efforts
            ? { efforts: modelContractReasoning.efforts }
            : {}),
          ...(modelContractReasoning.maxBudgetTokens !== undefined
            ? { maxBudgetTokens: modelContractReasoning.maxBudgetTokens }
            : {}),
        }
      : manifestReasoning
        ? {
            supported: manifestReasoning.enabled,
            defaultEnabled: manifestReasoning.enabled,
          }
        : undefined);
  /** 中文：固定方向是模型硬约束，优先于默认值；可切换模式保持元数据/声明的默认顺序。 */
  const reasoningContract = { ...fallbackReasoning, ...metadataReasoning };
  const reasoningDefaultEnabled =
    reasoningContract.supported === false
      ? false
      : reasoningContract.control === 'fixed_on'
        ? true
        : reasoningContract.control === 'fixed_off'
          ? false
          : (metadataReasoning?.defaultEnabled ??
            fallbackReasoning?.defaultEnabled);
  const reasoning = metadataReasoning
    ? {
        state: resolveReasoningState(reasoningContract),
        ...(reasoningDefaultEnabled !== undefined
          ? { defaultEnabled: reasoningDefaultEnabled }
          : {}),
        ...(reasoningContract.efforts
          ? { efforts: reasoningContract.efforts }
          : {}),
        ...(reasoningContract.defaultEffort &&
        reasoningContract.efforts?.includes(reasoningContract.defaultEffort)
          ? { defaultEffort: reasoningContract.defaultEffort }
          : {}),
        ...(metadataReasoning.maxBudgetTokens !== undefined
          ? { maxBudgetTokens: metadataReasoning.maxBudgetTokens }
          : {}),
        ...(metadataReasoning.maxOutputTokens !== undefined
          ? { maxOutputTokens: metadataReasoning.maxOutputTokens }
          : {}),
      }
    : fallbackReasoning
      ? {
          state: resolveReasoningState(fallbackReasoning),
          ...(reasoningDefaultEnabled !== undefined
            ? { defaultEnabled: reasoningDefaultEnabled }
            : {}),
          ...(fallbackReasoning.efforts
            ? { efforts: fallbackReasoning.efforts }
            : {}),
          ...(fallbackReasoning.defaultEffort
            ? { defaultEffort: fallbackReasoning.defaultEffort }
            : {}),
        }
      : { state: 'unknown' as const };

  const structuredOutputLevel =
    modelCapability?.structuredOutput ?? manifestStructuredOutput;
  const output = structuredOutputLevel
    ? {
        structuredOutput: 'supported' as const,
        structuredOutputLevel,
      }
    : { structuredOutput: 'unknown' as const };

  return {
    providerId: input.providerId,
    model,
    capabilitySource: modelCapability
      ? 'provider_metadata'
      : builtinReasoning || builtinInputModalities
        ? 'adapter_rule'
        : manifest
          ? 'manifest'
          : 'unknown',
    inputModalities: inputModalities ?? ['text'],
    imageInput: {
      state:
        inputModalities === undefined
          ? 'unknown'
          : inputModalities.includes('image')
            ? 'supported'
            : 'unsupported',
    },
    reasoning: {
      ...reasoning,
      ...(modelCapability?.reasoning?.available !== undefined
        ? { available: modelCapability.reasoning.available }
        : {}),
    },
    generation,
    output: {
      ...output,
      generationLimit:
        modelCapability?.generationLimit ??
        verifiedModelCapability?.generationLimit ??
        manifest?.capabilityDefaults?.request?.generationLimit ??
        'unknown',
    },
    constraints: verifiedModelCapability?.constraints ?? [],
  };
};
