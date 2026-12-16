import type {
  AuthModelCapabilities,
  AuthModelCapability,
} from 'shared/auth/types';
import type { ProviderModelCapabilityDiscoveryAdapter } from 'shared/providers/adapter';

/** 中文：单个 Ollama 模型能力探测的最长等待时间。 */
const OLLAMA_MODEL_CAPABILITY_TIMEOUT_MS = 5000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** 中文：把 /api/show 的 thinking 控制值转成公共能力；详细控制缺失时由能力列表兜底。 */
const resolveOllamaThinkingCapability = (
  /** 中文：/api/show 可选的 thinking 控制对象；缺省时由调用方结合 capabilities 处理。 */
  thinking: unknown
): AuthModelCapability['reasoning'] => {
  if (thinking === undefined) return undefined;
  if (
    !isRecord(thinking) ||
    !Array.isArray(thinking.values) ||
    !thinking.values.length
  )
    return {};
  const values = thinking.values;
  type Effort = NonNullable<
    NonNullable<AuthModelCapability['reasoning']>['defaultEffort']
  >;
  const isEffort = (value: unknown): value is Effort =>
    value === 'low' ||
    value === 'medium' ||
    value === 'high' ||
    value === 'max';
  if (!values.every(value => typeof value === 'boolean' || isEffort(value)))
    return {};
  const efforts = values.filter(isEffort);
  const canDisable = values.includes(false);
  const canEnable = values.includes(true) || efforts.length > 0;
  const defaultValue = values.some(value => value === thinking.default)
    ? thinking.default
    : undefined;
  // 中文：公共开关没有档位选择时，必须知道开启所用的官方档位；不能省略参数冒充开启。
  if (efforts.length > 0 && !isEffort(defaultValue)) return {};
  return {
    supported: canEnable,
    ...(canEnable
      ? { control: canDisable ? ('toggle' as const) : ('fixed_on' as const) }
      : {}),
    ...(defaultValue !== undefined
      ? { defaultEnabled: defaultValue !== false }
      : {}),
    // 中文：空数组也是明确声明，不能继承精确模型旧声明中的具名档位。
    efforts,
    ...(isEffort(defaultValue) ? { defaultEffort: defaultValue } : {}),
  };
};

const sanitizeBaseUrl = (baseUrl: string): string =>
  baseUrl.replace(/\/+$/, '');

const resolveOptionalBearerHeaders = (
  /** 中文：本地 Ollama 服务可选的访问密钥。 */
  apiKey: string
): Record<string, string> | undefined =>
  apiKey.trim() ? { Authorization: `Bearer ${apiKey}` } : undefined;

const resolveOllamaContextWindow = (
  /** 中文：Ollama /api/show 返回的模型元数据。 */
  modelInfo: Record<string, unknown>
): number | undefined => {
  const architecture = modelInfo['general.architecture'];
  const preferredKey =
    typeof architecture === 'string'
      ? `${architecture}.context_length`
      : undefined;
  const values = Object.entries(modelInfo)
    .filter(([key]) => key === preferredKey || key.endsWith('.context_length'))
    .map(([, value]) => value)
    .filter(
      (value): value is number =>
        typeof value === 'number' && Number.isFinite(value) && value > 0
    );
  return values.length > 0 ? Math.max(...values.map(Math.round)) : undefined;
};

const createLinkedAbortController = (signal?: AbortSignal) => {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) {
    controller.abort();
  } else {
    signal?.addEventListener('abort', abort, { once: true });
  }
  return {
    controller,
    cleanup: () => signal?.removeEventListener('abort', abort),
  };
};

/**
 * 中文：通过 Ollama /api/show 读取模型能力，并转换为公共能力快照。
 * 该函数只负责 Ollama 协议适配，不参与 Provider 选择、业务解析或计费。
 */
export const discoverOllamaModelCapabilities: ProviderModelCapabilityDiscoveryAdapter =
  async (
    /** 中文：模型目录层传入的 Ollama 配置、模型列表和取消信号。 */
    input
  ): Promise<AuthModelCapabilities> => {
    const modelCapabilities: AuthModelCapabilities = {};
    for (const model of input.models) {
      if (input.signal?.aborted) {
        break;
      }
      const { controller, cleanup } = createLinkedAbortController(input.signal);
      const timeoutId = setTimeout(
        () => controller.abort(),
        OLLAMA_MODEL_CAPABILITY_TIMEOUT_MS
      );
      try {
        const response = await fetch(
          `${sanitizeBaseUrl(input.config.baseUrl)}/api/show`,
          {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              ...(resolveOptionalBearerHeaders(input.config.apiKey) ?? {}),
            },
            body: JSON.stringify({ model }),
          }
        );
        if (!response.ok) {
          continue;
        }
        const payload = (await response.json()) as unknown;
        if (!isRecord(payload)) {
          continue;
        }
        /** 中文：只有服务端明确返回能力列表时，才能判断 reasoning 是否不支持。 */
        const capabilities =
          Array.isArray(payload.capabilities) &&
          payload.capabilities.every(value => typeof value === 'string')
            ? payload.capabilities
            : undefined;
        const modelInfo = isRecord(payload.model_info)
          ? payload.model_info
          : {};
        const contextWindowTokens = resolveOllamaContextWindow(modelInfo);
        const thinkingMetadataPresent = Object.hasOwn(payload, 'thinking');
        const discoveredThinking = resolveOllamaThinkingCapability(
          payload.thinking
        );
        const reasoning =
          discoveredThinking ??
          (capabilities
            ? capabilities.includes('thinking')
              ? thinkingMetadataPresent
                ? {}
                : { supported: true, control: 'toggle' as const }
              : { supported: false }
            : undefined);
        modelCapabilities[model] = {
          ...(capabilities
            ? {
                inputModalities: capabilities.includes('vision')
                  ? (['text', 'image'] as ('text' | 'image')[])
                  : (['text'] as ('text' | 'image')[]),
              }
            : {}),
          ...(contextWindowTokens !== undefined ? { contextWindowTokens } : {}),
          structuredOutput: 'json_schema',
          runtimeContextWindowConfigurable: true,
          ...(reasoning
            ? {
                reasoning: {
                  ...(capabilities?.includes('thinking')
                    ? { available: true }
                    : {}),
                  ...reasoning,
                },
              }
            : {}),
        };
      } catch {
        // 中文：单个模型探测失败时保留其他模型结果，由公共层决定整体降级。
      } finally {
        clearTimeout(timeoutId);
        cleanup();
      }
    }
    return modelCapabilities;
  };
