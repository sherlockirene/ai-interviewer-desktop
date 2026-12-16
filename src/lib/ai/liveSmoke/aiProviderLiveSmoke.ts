import type { AiProviderTransport } from '../AiProvider';
import type { AiProviderRequest } from '../types';

/** 当前可由桌面端 BYOK Adapter 直接验证的 Provider。 */
export type AiLiveProviderId =
  | 'openai'
  | 'claude'
  | 'ollama'
  | 'volcengine'
  | 'aliyun'
  | 'aliyun-mock';

/** 真实冒烟请求所需的私密运行配置；只传入 Provider，不写入报告。 */
export type AiLiveProviderConfig = {
  /** Provider 注册标识。 */
  providerId: AiLiveProviderId;
  /** 本次显式验证的模型。 */
  model: string;
  /** 本次显式验证的 BYOK API 地址。 */
  baseUrl: string;
  /** 本次显式提供的密钥；Ollama 本地服务允许为空。 */
  apiKey: string;
  /** 可安全输出的配置摘要，不包含密钥和 URL 路径。 */
  publicSummary: AiLiveProviderPublicSummary;
};

/** 可写入控制台或 CI 产物的脱敏配置摘要。 */
export type AiLiveProviderPublicSummary = {
  /** Provider 注册标识。 */
  providerId: AiLiveProviderId;
  /** 实际验证的模型。 */
  model: string;
  /** 请求地址的协议与主机，不包含路径、查询参数和认证信息。 */
  endpointOrigin: string;
};

/** 单个 Provider 的真实冒烟结果。 */
export type AiLiveProviderResult = AiLiveProviderPublicSummary & {
  /** Provider 是否通过最小结构化请求。 */
  status: 'passed' | 'failed';
  /** 请求耗时，单位毫秒。 */
  durationMs: number;
  /** 脱敏后的稳定说明。 */
  message: string;
};

/** 整次串行真实冒烟验证报告。 */
export type AiLiveProviderReport = {
  /** 进程建议退出码：0 全部通过，1 存在失败，2 未选择 Provider。 */
  exitCode: 0 | 1 | 2;
  /** 按用户选择顺序产生的验证结果。 */
  results: AiLiveProviderResult[];
};

/** 真实冒烟运行依赖，便于在测试中替换网络 Provider。 */
export type AiLiveProviderSmokeDependencies = {
  /** 用户显式选择的 Provider，按此顺序串行执行。 */
  providerIds: readonly AiLiveProviderId[];
  /** 单个 Provider 最长等待时间，默认 30 秒。 */
  timeoutMs?: number;
  /** 按 Provider 读取显式环境配置。 */
  resolveConfig: (providerId: AiLiveProviderId) => AiLiveProviderConfig;
  /** 复用桌面端既有 Adapter 创建 Provider。 */
  createProvider: (
    config: AiLiveProviderConfig,
    signalProvider: () => AbortSignal | undefined
  ) => AiProviderTransport;
};

const SUPPORTED_PROVIDER_IDS: readonly AiLiveProviderId[] = [
  'openai',
  'claude',
  'ollama',
  'volcengine',
  'aliyun',
  'aliyun-mock',
];

const DEFAULT_BASE_URLS: Record<AiLiveProviderId, string> = {
  openai: 'https://api.openai.com/v1',
  claude: 'https://api.anthropic.com/v1',
  ollama: 'http://localhost:11434',
  volcengine: 'https://ark.cn-beijing.volces.com/api/v3',
  aliyun: 'https://dashscope.aliyuncs.com/api/v1',
  'aliyun-mock': 'https://dashscope.aliyuncs.com/api/v1',
};

const LIVE_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'keyPoints', 'explanation'],
  properties: {
    summary: { type: 'string' },
    keyPoints: { type: 'array', items: { type: 'string' } },
    explanation: { type: 'string' },
  },
} as const;

/** 将命令行 Provider 列表解析为去重后的受支持标识。 */
export const parseLiveProviderIds = (rawValue: string): AiLiveProviderId[] => {
  const result: AiLiveProviderId[] = [];
  const seen = new Set<string>();
  for (const value of rawValue.split(',')) {
    const providerId = value.trim();
    if (!providerId || seen.has(providerId)) continue;
    if (!SUPPORTED_PROVIDER_IDS.includes(providerId as AiLiveProviderId)) {
      throw new Error(`不支持的 Provider: ${providerId}`);
    }
    seen.add(providerId);
    result.push(providerId as AiLiveProviderId);
  }
  return result;
};

const toEnvPrefix = (providerId: AiLiveProviderId): string =>
  providerId.toUpperCase().replaceAll('-', '_');

const normalizeBaseUrl = (baseUrl: string): string =>
  baseUrl.trim().replace(/\/+$/, '');

/** 只从调用者传入的显式环境读取单个 Provider 配置。 */
export const resolveLiveProviderConfig = (
  providerId: AiLiveProviderId,
  environment: Readonly<Record<string, string | undefined>>
): AiLiveProviderConfig => {
  const prefix = `AI_LIVE_${toEnvPrefix(providerId)}`;
  const model = environment[`${prefix}_MODEL`]?.trim();
  if (!model) throw new Error(`缺少 ${prefix}_MODEL`);

  const apiKey = environment[`${prefix}_API_KEY`]?.trim() ?? '';
  if (providerId !== 'ollama' && !apiKey) {
    throw new Error(`缺少 ${prefix}_API_KEY`);
  }

  const baseUrl = normalizeBaseUrl(
    environment[`${prefix}_BASE_URL`] ?? DEFAULT_BASE_URLS[providerId]
  );
  let endpointOrigin: string;
  try {
    endpointOrigin = new URL(baseUrl).origin;
  } catch {
    throw new Error(`${prefix}_BASE_URL 不是有效 URL`);
  }

  return {
    providerId,
    model,
    baseUrl,
    apiKey,
    publicSummary: { providerId, model, endpointOrigin },
  };
};

const createSmokeRequest = (): AiProviderRequest => ({
  prompt:
    '这是连接与结构化输出冒烟验证。仅返回 JSON：summary 为 ok，keyPoints 为空数组，explanation 为 ok。',
  outputJsonSchema: LIVE_OUTPUT_SCHEMA,
  resourcePolicy: {
    inputBudgetTokens: 256,
    contextWindowTokens: 1024,
    maxOutputTokens: 128,
    latencyClass: 'interactive',
  },
});

const runWithTimeout = async <T>(
  operation: () => Promise<T>,
  controller: AbortController,
  timeoutMs: number
): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new Error('live_smoke_timeout'));
    }, timeoutMs);
  });
  try {
    return await Promise.race([operation(), timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

/** 串行验证显式选择的 Provider，并只返回脱敏报告。 */
export const runAiProviderLiveSmoke = async (
  dependencies: AiLiveProviderSmokeDependencies
): Promise<AiLiveProviderReport> => {
  if (dependencies.providerIds.length === 0) {
    return { exitCode: 2, results: [] };
  }

  const timeoutMs = dependencies.timeoutMs ?? 30_000;
  const results: AiLiveProviderResult[] = [];
  for (const providerId of dependencies.providerIds) {
    const startedAt = Date.now();
    let summary: AiLiveProviderPublicSummary = {
      providerId,
      model: '未配置',
      endpointOrigin: '未配置',
    };
    try {
      const config = dependencies.resolveConfig(providerId);
      summary = config.publicSummary;
      const controller = new AbortController();
      const provider = dependencies.createProvider(
        config,
        () => controller.signal
      );
      await runWithTimeout(
        () => provider.generate(createSmokeRequest()),
        controller,
        timeoutMs
      );
      results.push({
        ...summary,
        status: 'passed',
        durationMs: Date.now() - startedAt,
        message: '最小结构化请求通过',
      });
    } catch (error) {
      results.push({
        ...summary,
        status: 'failed',
        durationMs: Date.now() - startedAt,
        message:
          error instanceof Error && error.message === 'live_smoke_timeout'
            ? '请求超时'
            : '配置或请求失败',
      });
    }
  }

  return {
    exitCode: results.every(result => result.status === 'passed') ? 0 : 1,
    results,
  };
};
