import { describe, expect, it, vi } from 'vitest';
import type { SttProviderAdapter } from '../stt/sttProviderAdapter';
import type {
  SttLocalSessionAdapter,
  SttLocalSessionExtensions,
  SttProviderSession,
  SttStoredAudioProviderAdapter,
  SttStreamingProviderAdapter,
} from '../stt/sttProviderAdapter';
import { createBuiltinSttProviderDefinitions } from '../stt/sttBuiltinProviderDefinitions';
import {
  createSttProviderRegistry,
  type SttProviderDefinition,
  type SttServerExecutionFactory,
  type SttServerSessionFactory,
  type SttServiceDefinition,
} from '../stt/sttProviderRegistry';
import type { SttServerExecution } from '../stt/sttExecutionTypes';
import { createBuiltinSttRuntimeRegistrations } from '../stt/sttProviderRuntimeRegistrations';
import { testSttProviderRegistry } from './testkit/sttProviderRegistry.testkit';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';

const createAdapter = (
  /** 中文：测试适配器对应的 Provider 标识。 */
  providerId: string
): SttProviderAdapter => ({
  providerId,
  /** 中文：Registry 测试只关心注册和查找，不执行真实音频请求。 */
  transcribe: vi.fn(),
});

const createStoredAudioAdapter = (
  /** 中文：测试文件适配器对应的 Provider 标识。 */
  providerId: string
): SttStoredAudioProviderAdapter => ({
  providerId,
  /** 中文：Registry 测试只验证文件适配器绑定，不执行真实协议。 */
  transcribe: vi.fn(),
});

const createUnaryService = (
  /** 中文：测试单次服务绑定的 Provider 适配器。 */
  adapter: SttProviderAdapter
): SttServiceDefinition => ({
  /** 中文：Service 归属适配器对应的 Provider。 */
  providerId: adapter.providerId,
  /** 中文：测试使用 OpenAI 当前窗口 Service 标识。 */
  serviceId: 'openai-window',
  /** 中文：测试 Service 使用单次执行形态。 */
  executionKind: 'unary',
  /** 中文：测试 Service 允许 BYOK 来源。 */
  supportedSources: ['byok'],
  /** 中文：测试 Service 不进入 Server 计费。 */
  serverBillingKind: null,
  /** 中文：测试 Service 的能力元数据。 */
  capability: getSttServiceCapability('openai', 'openai-window'),
  /** 中文：适配器绑定在具体 Service 上。 */
  adapter,
});

const createDefinition = (
  /** 中文：测试 Provider 下注册的单次服务。 */
  service: SttServiceDefinition
): SttProviderDefinition => ({
  /** 中文：注册描述沿用 Service 的 Provider 标识。 */
  providerId: service.providerId,
  /** 中文：Provider 注册描述只持有 Service 列表。 */
  services: [service],
});

/** 中文：测试本地长时识别适配器只验证注册和查找，不启动真实 Speech。 */
const createSessionAdapter = (
  /** 中文：测试适配器对应的本地 Provider 标识。 */
  providerId: string
): SttLocalSessionAdapter => ({
  providerId,
  startListening: vi.fn(),
  /** 中文：本地会话必须接收公共来源发送的统一音频片段。 */
  sendAudio: vi.fn().mockResolvedValue(undefined),
  /** 中文：本地会话事件订阅由公共执行器统一管理。 */
  onEvent: vi.fn(() => () => undefined),
  stop: vi.fn().mockResolvedValue(undefined),
});

const createStreamingAdapter = (
  /** 中文：测试云端长连接适配器对应的 Provider 标识。 */
  providerId: string
): SttStreamingProviderAdapter => {
  const session: SttProviderSession = {
    /** 中文：测试长连接只验证注册，不发送真实音频。 */
    sendAudio: vi.fn(),
    /** 中文：测试会话正常停止返回空文本结果。 */
    stop: vi.fn().mockResolvedValue({ value: { text: '' } }),
    /** 中文：测试会话支持真正取消底层连接。 */
    cancel: vi.fn().mockResolvedValue(undefined),
    /** 中文：测试会话事件订阅返回释放函数。 */
    onEvent: vi.fn(() => () => undefined),
  };
  return {
    /** 中文：适配器明确归属测试 Provider。 */
    providerId,
    /** 中文：打开一个 Provider 长连接会话。 */
    open: vi.fn(async () => session),
  };
};

describe('STT Provider Registry', () => {
  it('拒绝 local_session 声明 BYOK 来源，避免系统会话伪装成凭证请求', () => {
    const capability = getSttServiceCapability('macos', 'macos-native');

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试本地会话 Provider 只用于验证来源语义约束。 */
          providerId: 'future-local',
          services: [
            {
              /** 中文：Service 归属测试本地 Provider。 */
              providerId: 'future-local',
              /** 中文：测试本地会话 Service 的稳定标识。 */
              serviceId: 'future-local-session',
              /** 中文：本地系统会话使用 local_session 执行形态。 */
              executionKind: 'local_session',
              /** 中文：故意声明非法 BYOK 来源，验证注册阶段拒绝。 */
              supportedSources: ['byok'],
              /** 中文：本地会话不应进入 Server 计费。 */
              serverBillingKind: null,
              /** 中文：能力描述与测试 Service 的来源和标识保持一致。 */
              capability: {
                ...capability,
                serviceId: 'future-local-session',
                supportedSources: ['byok'],
                serverBillingKind: null,
              },
              /** 中文：提供会话适配器，确保失败原因来自来源语义而非缺少绑定。 */
              sessionAdapter: createSessionAdapter('future-local'),
            },
          ],
        },
      ])
    ).toThrow(
      'STT local_session service only supports local source: future-local:future-local-session'
    );
  });

  it('拒绝非 Server Service 声明 Server 计费，避免计费语义漂移', () => {
    const capability = getSttServiceCapability('tencent-asr', 'tencent-sentence');

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 unary Provider 只用于验证计费语义约束。 */
          providerId: 'future-byok',
          services: [
            {
              /** 中文：Service 归属测试 Provider。 */
              providerId: 'future-byok',
              /** 中文：测试按窗口识别 Service 的稳定标识。 */
              serviceId: 'future-byok-window',
              /** 中文：测试 Service 使用公共 unary 执行形态。 */
              executionKind: 'unary',
              /** 中文：BYOK Service 不允许进入 Server 计费。 */
              supportedSources: ['byok'],
              /** 中文：故意声明 Server 计费，验证注册阶段拒绝。 */
              serverBillingKind: 'per_request',
              /** 中文：能力描述与测试 Service 的来源和计费保持一致。 */
              capability: {
                ...capability,
                serviceId: 'future-byok-window',
                supportedSources: ['byok'],
                serverBillingKind: 'per_request',
              },
              /** 中文：提供单次适配器，确保失败原因来自计费语义。 */
              adapter: createAdapter('future-byok'),
            },
          ],
        },
      ])
    ).toThrow(
      'STT non-server service cannot declare Server billing: future-byok:future-byok-window'
    );
  });

  it('拒绝 Server Service 缺少计费声明，避免进入无计费控制面的请求', () => {
    const capability = getSttServiceCapability('tencent-asr', 'tencent-sentence');
    const serverExecutionFactory: SttServerExecutionFactory = {
      /** 中文：测试工厂只用于排除“缺少工厂”这一更早错误。 */
      providerId: 'future-server',
      /** 中文：测试不执行真实 Server 请求。 */
      create: vi.fn(() => ({}) as SttServerExecution),
    };

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Server Provider 只用于验证计费声明约束。 */
          providerId: 'future-server',
          services: [
            {
              /** 中文：Service 归属测试 Server Provider。 */
              providerId: 'future-server',
              /** 中文：测试 Server unary Service 的稳定标识。 */
              serviceId: 'future-server-window',
              /** 中文：Server 一句话识别使用 unary 执行形态。 */
              executionKind: 'unary',
              /** 中文：故意声明 Server 来源但不声明计费粒度。 */
              supportedSources: ['server'],
              /** 中文：无计费类型的 Server Service 必须在注册阶段拒绝。 */
              serverBillingKind: null,
              /** 中文：能力描述与测试 Service 的来源和计费保持一致。 */
              capability: {
                ...capability,
                serviceId: 'future-server-window',
                supportedSources: ['server'],
                serverBillingKind: null,
              },
              /** 中文：提供单次适配器，验证失败不依赖 Provider 绑定缺失。 */
              adapter: createAdapter('future-server'),
              /** 中文：提供 Server 执行工厂，排除工厂缺失导致的提前失败。 */
              serverExecutionFactory,
            },
          ],
        },
      ])
    ).toThrow(
      'STT Server service must declare billing: future-server:future-server-window'
    );
  });

  it('本地 Service 只依赖通用会话端口，不被 macOS 专属扩展阻塞', () => {
    const adapter = createSessionAdapter('future-local');
    const capability = getSttServiceCapability('macos', 'macos-native');
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试未来本地 Provider 不提供任何 macOS 扩展能力。 */
        providerId: 'future-local',
        services: [
          {
            /** 中文：本地公共会话适配器的 Provider 归属。 */
            providerId: 'future-local',
            /** 中文：未来本地 Service 的稳定标识。 */
            serviceId: 'future-local-session',
            /** 中文：本地 Service 采用通用 local_session 形态。 */
            executionKind: 'local_session',
            /** 中文：本地 Service 只允许 local 来源。 */
            supportedSources: ['local'],
            /** 中文：本地 Service 不进入 Server 计费。 */
            serverBillingKind: null,
            /** 中文：测试能力描述只复用已有本地会话协议元数据。 */
            capability: {
              ...capability,
              serviceId: 'future-local-session',
              /** 中文：该测试只验证实时通用会话，不声明 Provider 原生文件协议。 */
              storedAudio: {
                executionKind: 'common_audio',
                serverBillingKind: null,
              },
            },
            /** 中文：故意不提供 macOS 权限、录音轮换等专属方法。 */
            sessionAdapter: adapter,
          },
        ],
      },
    ]);

    expect(
      registry.resolve({
        providerId: 'future-local',
        serviceId: 'future-local-session',
      })
        .sessionAdapter
    ).toBe(adapter);
  });

  it('本地 Service 的扩展按能力可选，不要求实现整套 macOS 专属方法', () => {
    const adapter = createSessionAdapter('future-local');
    const extensions = {
      /** 中文：测试 Provider 只需要自己的配置热更新扩展。 */
      updateConfig: vi.fn().mockResolvedValue(undefined),
    } satisfies SttLocalSessionExtensions;
    const capability = getSttServiceCapability('macos', 'macos-native');
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试未来本地 Provider 只注册通用会话和一项扩展。 */
        providerId: 'future-local',
        services: [
          {
            /** 中文：本地公共会话适配器的 Provider 归属。 */
            providerId: 'future-local',
            /** 中文：未来本地 Service 的稳定标识。 */
            serviceId: 'future-local-session',
            /** 中文：本地 Service 采用通用 local_session 形态。 */
            executionKind: 'local_session',
            /** 中文：本地 Service 只允许 local 来源。 */
            supportedSources: ['local'],
            /** 中文：本地 Service 不进入 Server 计费。 */
            serverBillingKind: null,
            /** 中文：测试能力描述只复用已有本地会话协议元数据。 */
            capability: {
              ...capability,
              serviceId: 'future-local-session',
              /** 中文：该测试只验证实时扩展可选，不声明原生文件 Adapter。 */
              storedAudio: {
                executionKind: 'common_audio',
                serverBillingKind: null,
              },
            },
            /** 中文：通用会话和扩展分开注册，扩展不要求 macOS 全套能力。 */
            sessionAdapter: adapter,
            sessionExtensions: extensions,
          },
        ],
      },
    ]);

    expect(
      registry.resolve({
        providerId: 'future-local',
        serviceId: 'future-local-session',
      })
        .sessionExtensions
    ).toBe(extensions);
  });

  it('拒绝缺少统一外部音频入口的 local_session Service，避免运行时静默丢弃音频', () => {
    const capability = getSttServiceCapability('macos', 'macos-native');
    const sessionAdapter = {
      /** 中文：故意省略 sendAudio，验证本地会话不能再依赖隐式内部采集旁路。 */
      providerId: 'future-local',
      /** 中文：启动端口仍存在，确保失败原因来自外部音频入口缺失。 */
      startListening: vi.fn().mockResolvedValue(undefined),
      /** 中文：保留事件端口，模拟一个看似可启动但不能接收公共音频的 Adapter。 */
      onEvent: vi.fn(() => () => undefined),
      /** 中文：保留停止端口，排除生命周期方法缺失造成的干扰。 */
      stop: vi.fn().mockResolvedValue(undefined),
    } as unknown as SttLocalSessionAdapter;

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Provider 只注册一次。 */
          providerId: 'future-local',
          services: [
            {
              /** 中文：Service 归属测试本地 Provider。 */
              providerId: 'future-local',
              /** 中文：本地会话 Service 的稳定标识。 */
              serviceId: 'future-local-session',
              /** 中文：本地 Service 使用统一 local_session 执行形态。 */
              executionKind: 'local_session',
              /** 中文：本地 Service 只允许 local 来源。 */
              supportedSources: ['local'],
              /** 中文：本地会话不进入 Server 计费。 */
              serverBillingKind: null,
              /** 中文：能力描述与 Service 的身份和执行形态一致。 */
              capability: {
                ...capability,
                serviceId: 'future-local-session',
              },
              /** 中文：故意注入不完整 Adapter，验证装配期失败。 */
              sessionAdapter,
            },
          ],
        },
      ])
    ).toThrow(
      'STT local session service requires sendAudio: future-local:future-local-session'
    );
  });

  it('未注入开发 mock 适配器时不把不可执行的 mock Service 放入默认 Registry', () => {
    expect(() =>
      testSttProviderRegistry.resolve({
        providerId: 'aliyun-stt-mock',
        serviceId: 'aliyun-streaming-mock',
      })
    ).toThrow('Unsupported STT service: aliyun-stt-mock:aliyun-streaming-mock');
  });

  it('Provider 原生保存音频缺少文件适配器时不进入 Registry，禁止静默回退公共文件协议', () => {
    const definitions = createBuiltinSttProviderDefinitions({
      /** 中文：只注入 macOS 会话适配器，故意不注入保存音频 Adapter。 */
      runtimeRegistrations: createBuiltinSttRuntimeRegistrations({
        macos: {
          /** 中文：禁止只保留实时绑定却伪装保存音频能力可执行。 */
          sessionBinding: { adapter: createSessionAdapter('macos') },
        },
      }),
    });

    expect(
      definitions.find(definition => definition.providerId === 'macos')
    ).toBeUndefined();
  });

  it('必需运行时绑定缺失时在装配阶段失败，不允许能力被静默过滤', () => {
    expect(() =>
      createBuiltinSttProviderDefinitions({
        /** 中文：故意只声明 Provider，不注入 OpenAI 的运行时 Service。 */
        runtimeRegistrations: [
          {
          /** 中文：OpenAI 在生产运行时必须有可执行的单次适配器。 */
          providerId: 'openai',
          entry: {
            /** 中文：故意省略 openai-window 绑定，验证必需能力不能静默消失。 */
            services: [],
          },
          },
        ],
      })
    ).toThrow(
      'STT runtime binding is required: openai:openai-window'
    );
  });

  it('按 Provider 和 Service 注入开发 mock 的流式适配器与会话计费工厂', () => {
    const serverSessionFactory: SttServerSessionFactory = {
      /** 中文：测试工厂只验证 Registry 装配，不执行真实控制面请求。 */
      providerId: 'aliyun-stt-mock',
      /** 中文：实际 mock 会话在 preload 装配根中注入。 */
      create: vi.fn(() => {
        throw new Error('not executed in registry test');
      }),
    };
    const definitions = createBuiltinSttProviderDefinitions({
      /** 中文：测试 Provider 以自身 Service 注册描述接入，不修改 Registry。 */
      runtimeRegistrations: createBuiltinSttRuntimeRegistrations({
        /** 中文：开发 Mock 在完整内置装配上以追加注册方式接入。 */
        additional: [
          {
            /** 中文：开发 Mock 的 Provider 归属。 */
            providerId: 'aliyun-stt-mock',
            entry: {
              services: [
                {
                  /** 中文：开发 Mock 的长连接 Service 标识。 */
                  serviceId: 'aliyun-streaming-mock',
                  /** 中文：开发 Mock 的云端长连接协议适配器。 */
                  streamingAdapter: createStreamingAdapter('aliyun-stt-mock'),
                  /** 中文：开发 Mock 的公共 Server 会话计费工厂。 */
                  serverSessionFactory,
                },
              ],
            },
          },
        ],
      }),
    });
    const registry = createSttProviderRegistry(definitions);

    expect(
      registry.resolve({
        providerId: 'aliyun-stt-mock',
        serviceId: 'aliyun-streaming-mock',
      })
    ).toMatchObject({
      providerId: 'aliyun-stt-mock',
      serviceId: 'aliyun-streaming-mock',
      executionKind: 'streaming',
      streamingAdapter: expect.any(Object),
      serverSessionFactory,
    });
  });

  it('普通 unary Service 只注册公共 unary 适配器', () => {
    const service = testSttProviderRegistry.resolve({
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
    });

    expect(service.executionKind).toBe('unary');
    expect(service.adapter).toBeDefined();
  });

  it('按大小写无关的 Provider 和 Service 标识返回显式服务', () => {
    const adapter = createAdapter('OpenAI');
    const service = createUnaryService(adapter);
    const registry = createSttProviderRegistry([createDefinition(service)]);

    expect(
      registry.resolve({
        providerId: ' openai ',
        serviceId: ' OPENAI-WINDOW ',
      })
    ).toBe(service);
    expect(
      registry.resolve({
        providerId: 'openai',
        serviceId: 'openai-window',
      }).adapter
    ).toBe(adapter);
  });

  it('拒绝没有能力目录对应项的运行时 Service 注册，避免装配静默丢失', () => {
    expect(() =>
      createBuiltinSttProviderDefinitions({
        /** 中文：测试注册描述故意使用不存在的 Service 标识。 */
        runtimeRegistrations: [
          {
            /** 中文：Provider 本身存在于共享能力目录。 */
            providerId: 'openai',
            entry: {
              services: [
                {
                  /** 中文：错误 Service 不允许被静默忽略。 */
                  serviceId: 'openai-typo',
                  /** 中文：适配器归属真实 OpenAI Provider。 */
                  adapter: createAdapter('openai'),
                },
              ],
            },
          },
        ],
      })
    ).toThrow('STT runtime registration service is not declared');
  });

  it('未知 Service 不会回退到其他协议', () => {
    const registry = createSttProviderRegistry([
      createDefinition(createUnaryService(createAdapter('openai'))),
    ]);

    expect(() =>
      registry.resolve({
        providerId: 'openai',
        serviceId: 'aliyun-window',
      })
    ).toThrow(
      'Unsupported STT service: openai:aliyun-window'
    );
  });

  it('拒绝空标识和重复 Provider，避免运行时出现分叉服务', () => {
    expect(() =>
      createSttProviderRegistry([
        createDefinition(createUnaryService(createAdapter('   '))),
      ])
    ).toThrow('STT provider definition id cannot be empty');
    expect(() =>
      createSttProviderRegistry([
        createDefinition(createUnaryService(createAdapter('openai'))),
        createDefinition(createUnaryService(createAdapter('OpenAI'))),
      ])
    ).toThrow('Duplicate STT provider definition: openai');
  });

  it('显式测试 Registry 统一持有内置 Service 适配器', () => {
    const first = testSttProviderRegistry.resolve({
      providerId: 'openai',
      serviceId: 'openai-window',
    });
    const second = testSttProviderRegistry.resolve({
      providerId: 'openai',
      serviceId: 'openai-window',
    });

    expect(first.providerId).toBe('openai');
    expect(first.adapter?.providerId).toBe('openai');
    expect(
      testSttProviderRegistry.resolve({
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
      }).adapter?.providerId
    ).toBe('tencent-asr');
    expect(second).toBe(first);
  });

  it('同一 Provider 可以按 Service 独立查找 Server 执行工厂', () => {
    const serverExecution = {} as SttServerExecution;
    const createServerExecution = vi.fn(() => serverExecution);
    const service: SttServiceDefinition = {
      /** 中文：Server 测试 Service 归属 Tencent Provider。 */
      providerId: 'Tencent-ASR',
      /** 中文：Server 测试使用 Tencent 句窗 Service。 */
      serviceId: 'tencent-sentence',
      /** 中文：Tencent 句窗 Service 使用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：Tencent 句窗 Service 允许 BYOK 和 Server 来源。 */
      supportedSources: ['byok', 'server'],
      /** 中文：Tencent Server 按句窗请求计费。 */
      serverBillingKind: 'per_request',
      /** 中文：Server 测试复用 Tencent Service 能力元数据。 */
      capability: getSttServiceCapability('tencent-asr', 'tencent-sentence'),
      /** 中文：Server 测试同时绑定单次协议适配器，满足 Service 装配契约。 */
      adapter: createAdapter('tencent-asr'),
      /** 中文：Server 执行工厂绑定在 Tencent 句窗 Service 上。 */
      serverExecutionFactory: {
        /** 中文：控制面工厂归属 Tencent Provider。 */
        providerId: 'Tencent-ASR',
        /** 中文：控制面工厂返回公共执行依赖。 */
        create: createServerExecution,
      },
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：Server 测试 Provider 只注册 Service。 */
        providerId: 'Tencent-ASR',
        services: [service],
      },
    ]);

    const resolved = registry.resolve({
      providerId: ' tencent-asr ',
      serviceId: 'tencent-sentence',
    });
    expect(resolved.serverExecutionFactory?.create({} as never)).toBe(
      serverExecution
    );
    expect(createServerExecution).toHaveBeenCalledTimes(1);
  });

  it('本地会话适配器绑定在具体 Service 上，不由 Registry 维护 Provider 级入口', () => {
    const adapter = createSessionAdapter('macos');
    const registry = createSttProviderRegistry([
      {
        /** 中文：本地测试 Provider 的唯一注册标识。 */
        providerId: 'macos',
        services: [
          {
            /** 中文：本地 Service 归属 macOS Provider。 */
            providerId: 'macos',
            /** 中文：本地 Service 使用 macOS 原生标识。 */
            serviceId: 'macos-native',
            /** 中文：本地 Service 使用本地会话执行形态。 */
            executionKind: 'local_session',
            /** 中文：本地 Service 只允许 local 来源。 */
            supportedSources: ['local'],
            /** 中文：本地 Service 不进入 Server 计费。 */
            serverBillingKind: null,
            /** 中文：本地 Service 复用 macOS 能力描述。 */
            capability: getSttServiceCapability('macos', 'macos-native'),
            /** 中文：本地 Service 绑定会话适配器。 */
            sessionAdapter: adapter,
            /** 中文：macOS 原生文件能力也绑定测试文件适配器。 */
            storedAudioAdapter: createStoredAudioAdapter('macos'),
          },
        ],
      },
    ]);

    expect(
      registry.resolve({
        providerId: ' MACOS ',
        serviceId: 'macos-native',
      }).sessionAdapter
    ).toBe(adapter);
  });

  it('注册描述只通过 Service 暴露能力和适配器', () => {
    const adapter = createAdapter('openai');
    const service = createUnaryService(adapter);
    const definition = createDefinition(service);
    const registry = createSttProviderRegistry([definition]);

    expect(
      registry.resolve({
        providerId: 'openai',
        serviceId: 'openai-window',
      })
    ).toBe(service);
    expect(
      registry.resolve({
        providerId: 'openai',
        serviceId: 'openai-window',
      }).capability
    ).toBe(service.capability);
    expect(registry).not.toHaveProperty('resolveService');
    expect(registry).not.toHaveProperty('resolveFile');
    expect(registry).not.toHaveProperty('resolveSession');
    expect(registry).not.toHaveProperty('resolveServer');
    expect(registry).not.toHaveProperty('getCapability');
    expect(registry).not.toHaveProperty('supportsMode');
  });

  it('拒绝 Service 与适配器的 Provider 标识漂移', () => {
    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：注册描述声明 OpenAI Provider。 */
          providerId: 'openai',
          services: [
            {
              /** 中文：Service 归属 OpenAI Provider。 */
              providerId: 'openai',
              /** 中文：Service 使用 OpenAI 当前窗口标识。 */
              serviceId: 'openai-window',
              /** 中文：Service 使用单次执行形态。 */
              executionKind: 'unary',
              /** 中文：Service 允许 BYOK 来源。 */
              supportedSources: ['byok'],
              /** 中文：Service 不进入 Server 计费。 */
              serverBillingKind: null,
              /** 中文：Service 能力元数据来自 OpenAI。 */
              capability: getSttServiceCapability('openai', 'openai-window'),
              /** 中文：适配器故意声明 Tencent，模拟 Service 漂移。 */
              adapter: createAdapter('tencent-asr'),
            },
          ],
        },
      ])
    ).toThrow('STT service adapter mismatch: openai');
  });

  it('同一 Provider 可以按 Service 独立解析单次和长连接服务', () => {
    const unaryAdapter = createAdapter('dual-provider');
    const streamingAdapter = createStreamingAdapter('dual-provider');
    const unaryService: SttServiceDefinition = {
      /** 中文：按次 Service 归属同一个 Provider。 */
      providerId: 'dual-provider',
      /** 中文：按次 Service 的唯一标识。 */
      serviceId: 'single-sentence',
      /** 中文：按次 Service 使用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：按次 Service 允许 BYOK 来源。 */
      supportedSources: ['byok'],
      /** 中文：按次 Service 不进入 Server 计费。 */
      serverBillingKind: null,
      /** 中文：按次 Service 复用 OpenAI 的基础能力元数据。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'single-sentence',
      },
      /** 中文：按次 Service 绑定自己的协议适配器。 */
      adapter: unaryAdapter,
    };
    const streamingService: SttServiceDefinition = {
      /** 中文：长连接 Service 归属同一个 Provider。 */
      providerId: 'dual-provider',
      /** 中文：长连接 Service 的唯一标识。 */
      serviceId: 'long-stream',
      /** 中文：长连接 Service 使用流式执行形态。 */
      executionKind: 'streaming',
      /** 中文：长连接 Service 允许 Server 来源。 */
      supportedSources: ['server'],
      /** 中文：长连接 Service 按会话时长进入 Server 计费。 */
      serverBillingKind: 'per_session_duration',
      /** 中文：长连接 Service 复用基础能力并声明自身标识。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'long-stream',
        executionKind: 'streaming',
        supportedSources: ['server'],
        serverBillingKind: 'per_session_duration',
        /** 中文：保存音频也按会话时长进入 Server 计费。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: 'per_session_duration',
        },
      },
      /** 中文：长连接 Service 绑定自己的会话适配器。 */
      streamingAdapter,
      /** 中文：Server 长连接必须绑定一次会话级计费工厂。 */
      serverSessionFactory: {
        /** 中文：测试工厂归属同一双 Service Provider。 */
        providerId: 'dual-provider',
        /** 中文：该测试只验证注册，不创建真实计费依赖。 */
        create: vi.fn(() => undefined as never),
      },
    };
    const registry = createSttProviderRegistry([
      {
        /** 中文：双 Service Provider 只注册一次。 */
        providerId: 'dual-provider',
        /** 中文：同一 Provider 下同时注册按次和长连接 Service。 */
        services: [unaryService, streamingService],
      },
    ]);

    expect(
      registry.resolve({
        providerId: ' DUAL-PROVIDER ',
        serviceId: 'single-sentence',
      })
    ).toBe(unaryService);
    expect(
      registry.resolve({
        providerId: 'dual-provider',
        serviceId: 'long-stream',
      })
    ).toBe(streamingService);
    expect(streamingService.streamingAdapter).toBe(streamingAdapter);
    expect(streamingService.adapter).toBeUndefined();
  });

  it('拒绝没有会话适配器的 streaming Service，避免插件运行时才失败', () => {
    const service: SttServiceDefinition = {
      /** 中文：测试云端长连接 Service 的 Provider 归属。 */
      providerId: 'future-provider',
      /** 中文：测试云端长连接 Service 的稳定标识。 */
      serviceId: 'future-stream',
      /** 中文：该 Service 声明必须使用长连接执行形态。 */
      executionKind: 'streaming',
      /** 中文：测试 Service 只允许 BYOK 来源。 */
      supportedSources: ['byok'],
      /** 中文：测试 Service 不进入 Server 计费。 */
      serverBillingKind: null,
      /** 中文：测试 Service 的能力元数据同步声明 streaming。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-stream',
        executionKind: 'streaming',
      },
      /** 中文：故意省略 streaming Adapter，验证注册期拒绝。 */
    };

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Provider 只注册一次。 */
          providerId: 'future-provider',
          services: [service],
        },
      ])
    ).toThrow(
      'STT streaming service requires session adapter: future-provider:future-stream'
    );
  });

  it('拒绝没有单次适配器的 unary Service，避免请求运行时才失败', () => {
    const adapter = createAdapter('future-unary');
    const { adapter: _unusedAdapter, ...service } = createUnaryService(adapter);
    const unaryService: SttServiceDefinition = {
      /** 中文：测试单次 Service 的 Provider 归属。 */
      ...service,
      /** 中文：测试使用未来 Provider 的显式 Service 标识。 */
      providerId: 'future-unary',
      serviceId: 'future-single',
      /** 中文：能力元数据同步声明未来单次 Service。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-single',
      },
      /** 中文：故意省略 unary Adapter，验证注册阶段失败。 */
    };

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Provider 只注册一次。 */
          providerId: 'future-unary',
          services: [unaryService],
        },
      ])
    ).toThrow(
      'STT unary service requires adapter: future-unary:future-single'
    );
  });

  it('拒绝没有 Server 执行工厂的 Server Service，避免计费链运行时才失败', () => {
    const adapter = createAdapter('future-server');
    const serverService: SttServiceDefinition = {
      /** 中文：测试 Server Service 的 Provider 归属。 */
      providerId: 'future-server',
      /** 中文：测试 Server Service 的稳定标识。 */
      serviceId: 'future-single',
      /** 中文：Server 测试使用单次执行形态。 */
      executionKind: 'unary',
      /** 中文：Server Service 只声明平台计费来源。 */
      supportedSources: ['server'],
      /** 中文：Server Service 按单次请求计费。 */
      serverBillingKind: 'per_request',
      /** 中文：能力元数据与 Service 身份和计费粒度保持一致。 */
      capability: {
        ...getSttServiceCapability('tencent-asr', 'tencent-sentence'),
        serviceId: 'future-single',
        supportedSources: ['server'],
      },
      /** 中文：绑定 unary Adapter，单独验证缺少 Server 工厂。 */
      adapter,
      /** 中文：故意省略 Server 工厂，验证注册阶段失败。 */
    };

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Provider 只注册一次。 */
          providerId: 'future-server',
          services: [serverService],
        },
      ])
    ).toThrow(
      'STT server service requires server execution factory: future-server:future-single'
    );
  });

  it('拒绝没有 Server 会话工厂的 streaming Service，避免长连接绕过计费链', () => {
    const streamingAdapter = createStreamingAdapter('future-stream-server');
    const service: SttServiceDefinition = {
      /** 中文：测试 Server 长连接 Service 的 Provider 归属。 */
      providerId: 'future-stream-server',
      /** 中文：测试 Server 长连接 Service 的稳定标识。 */
      serviceId: 'future-long-stream',
      /** 中文：该 Service 使用云端长连接执行形态。 */
      executionKind: 'streaming',
      /** 中文：该 Service 只允许 Server 来源。 */
      supportedSources: ['server'],
      /** 中文：该 Service 按会话时长进入公共计费。 */
      serverBillingKind: 'per_session_duration',
      /** 中文：能力元数据同步声明长连接和 Server 来源。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-long-stream',
        executionKind: 'streaming',
        supportedSources: ['server'],
        serverBillingKind: 'per_session_duration',
        /** 中文：保存音频也按会话时长进入 Server 计费。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: 'per_session_duration',
        },
      },
      /** 中文：绑定云端长连接协议适配器。 */
      streamingAdapter,
      /** 中文：故意省略 Server 会话计费工厂，验证注册阶段失败。 */
    };

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Provider 只注册一次。 */
          providerId: 'future-stream-server',
          services: [service],
        },
      ])
    ).toThrow(
      'STT streaming server service requires session factory: future-stream-server:future-long-stream'
    );
  });

  it('拒绝 streaming Server Service 使用按请求计费，避免长连接切成多次计费', () => {
    const streamingAdapter = createStreamingAdapter('future-stream-server');
    const service: SttServiceDefinition = {
      /** 中文：测试流式 Server Service 的 Provider 归属。 */
      providerId: 'future-stream-server',
      /** 中文：测试流式 Server Service 的稳定标识。 */
      serviceId: 'future-long-stream',
      /** 中文：该 Service 使用云端长连接执行形态。 */
      executionKind: 'streaming',
      /** 中文：该 Service 允许 Server 来源。 */
      supportedSources: ['server'],
      /** 中文：故意声明错误的按请求计费粒度。 */
      serverBillingKind: 'per_request',
      /** 中文：能力元数据同步保留错误的计费声明，验证注册期校验。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-long-stream',
        executionKind: 'streaming',
        supportedSources: ['server'],
        serverBillingKind: 'per_request',
        /** 中文：保存音频仍声明正确的会话级计费，隔离本测试目标。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: 'per_session_duration',
        },
      },
      /** 中文：绑定云端长连接协议适配器。 */
      streamingAdapter,
      /** 中文：绑定会话工厂，但计费粒度仍然故意错误。 */
      serverSessionFactory: {
        /** 中文：测试会话工厂归属同一 Provider。 */
        providerId: 'future-stream-server',
        /** 中文：测试工厂不创建真实计费依赖。 */
        create: vi.fn(() => undefined as never),
      },
    };

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Provider 只注册一次。 */
          providerId: 'future-stream-server',
          services: [service],
        },
      ])
    ).toThrow(
      'STT streaming server service requires per_session_duration billing: future-stream-server:future-long-stream'
    );
  });

  it('拒绝仅 BYOK 的 streaming Service 挂载 Server 会话工厂，避免出现无来源计费绑定', () => {
    const streamingAdapter = createStreamingAdapter('future-byok-stream');
    const service: SttServiceDefinition = {
      /** 中文：测试 BYOK 流式 Service 的 Provider 归属。 */
      providerId: 'future-byok-stream',
      /** 中文：测试 BYOK 流式 Service 的稳定标识。 */
      serviceId: 'future-long-stream',
      /** 中文：该 Service 使用云端长连接执行形态。 */
      executionKind: 'streaming',
      /** 中文：该 Service 故意只允许 BYOK 来源。 */
      supportedSources: ['byok'],
      /** 中文：BYOK Service 不应该声明 Server 计费粒度。 */
      serverBillingKind: null,
      /** 中文：能力元数据同步声明 BYOK 长连接。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-long-stream',
        executionKind: 'streaming',
        supportedSources: ['byok'],
      },
      /** 中文：绑定 BYOK 云端长连接协议适配器。 */
      streamingAdapter,
      /** 中文：故意挂载不应存在的 Server 会话工厂。 */
      serverSessionFactory: {
        /** 中文：测试工厂归属同一 Provider。 */
        providerId: 'future-byok-stream',
        /** 中文：测试工厂不创建真实计费依赖。 */
        create: vi.fn(() => undefined as never),
      },
    };

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Provider 只注册一次。 */
          providerId: 'future-byok-stream',
          services: [service],
        },
      ])
    ).toThrow(
      'STT server session factory requires streaming server service: future-byok-stream:future-long-stream'
    );
  });

  it('拒绝 streaming Service 挂载旧的按次 Server 工厂，避免公共计费入口分叉', () => {
    const streamingAdapter = createStreamingAdapter('future-stream-server');
    const service: SttServiceDefinition = {
      /** 中文：测试长连接 Service 的 Provider 归属。 */
      providerId: 'future-stream-server',
      /** 中文：测试长连接 Service 的稳定标识。 */
      serviceId: 'future-long-stream',
      /** 中文：该 Service 使用云端长连接执行形态。 */
      executionKind: 'streaming',
      /** 中文：该 Service 允许 Server 来源。 */
      supportedSources: ['server'],
      /** 中文：长连接使用会话级计费。 */
      serverBillingKind: 'per_session_duration',
      /** 中文：能力元数据同步声明会话级 Server 计费。 */
      capability: {
        ...getSttServiceCapability('openai', 'openai-window'),
        serviceId: 'future-long-stream',
        executionKind: 'streaming',
        supportedSources: ['server'],
        serverBillingKind: 'per_session_duration',
        /** 中文：保存音频也按会话时长进入 Server 计费。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: 'per_session_duration',
        },
      },
      /** 中文：绑定正确的云端长连接协议适配器。 */
      streamingAdapter,
      /** 中文：故意绑定单次 Server 执行工厂，验证流式注册期拒绝。 */
      serverExecutionFactory: {
        /** 中文：测试旧工厂归属同一 Provider。 */
        providerId: 'future-stream-server',
        /** 中文：测试工厂不创建真实公共执行依赖。 */
        create: vi.fn(() => undefined as never),
      },
      /** 中文：同时绑定正确的会话工厂，隔离本测试目标。 */
      serverSessionFactory: {
        /** 中文：测试会话工厂归属同一 Provider。 */
        providerId: 'future-stream-server',
        /** 中文：测试工厂不创建真实计费依赖。 */
        create: vi.fn(() => undefined as never),
      },
    };

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Provider 只注册一次。 */
          providerId: 'future-stream-server',
          services: [service],
        },
      ])
    ).toThrow(
      'STT service server execution factory shape mismatch: future-stream-server:future-long-stream'
    );
  });

  it('拒绝没有本地会话适配器的 local_session Service，避免启动后才失败', () => {
    const service: SttServiceDefinition = {
      /** 中文：测试本地 Service 的 Provider 归属。 */
      providerId: 'future-local',
      /** 中文：测试本地会话 Service 的稳定标识。 */
      serviceId: 'future-native',
      /** 中文：该 Service 声明使用本地会话执行形态。 */
      executionKind: 'local_session',
      /** 中文：本地会话只允许 local 来源。 */
      supportedSources: ['local'],
      /** 中文：本地能力不进入 Server 计费。 */
      serverBillingKind: null,
      /** 中文：能力元数据与本地 Service 身份一致。 */
      capability: {
        ...getSttServiceCapability('macos', 'macos-native'),
        serviceId: 'future-native',
        /** 中文：本测试只验证缺少实时会话适配器，不声明原生文件协议。 */
        storedAudio: {
          executionKind: 'common_audio',
          serverBillingKind: null,
        },
      },
      /** 中文：故意省略本地会话适配器，验证注册阶段失败。 */
    };

    expect(() =>
      createSttProviderRegistry([
        {
          /** 中文：测试 Provider 只注册一次。 */
          providerId: 'future-local',
          services: [service],
        },
      ])
    ).toThrow(
      'STT local session service requires session adapter: future-local:future-native'
    );
  });
});
