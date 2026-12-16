/** 中文：同一合成意图跨来源复用公共生命周期；外部服务全部注入。 */
import { describe, expect, it, vi } from 'vitest';
import type { TtsExecutionDependencies } from '../ttsExecution';
import type { TtsProviderAdapter } from '../ttsProviderAdapter';

const route = (source: 'byok' | 'server' | 'local') => ({
  domain: 'tts' as const,
  providerId: 'fixture',
  serviceId: 'speech',
  source,
  model: 'speech-model',
  voiceId: 'voice',
  baseUrl: 'https://example.test/api/v1',
  selectionKey: `tts:fixture:${source}`,
  fallbackReason: null,
  ...(source === 'byok'
    ? { secretsProfileId: 'profile', credentialId: 'key' }
    : {}),
});
const audio = {
  bytes: new Uint8Array([82, 73, 70, 70]).buffer,
  mimeType: 'audio/wav' as const,
};
const load = () => import('../ttsExecution').catch(() => null);

describe('TTS execution', () => {
  it('rejects malformed frozen sources before all external calls', async () => {
    const module = await load();
    const synthesize = vi.fn();
    const credential = vi.fn();
    const control = vi.fn();
    const result = await module
      ?.executeTtsSynthesis(
        {
          route: { ...route('local'), source: 'invalid' } as never,
          intent: { text: '题干' },
          requestKey: 'bad-source',
        },
        {
          registry: {
            resolve: () => ({
              providerId: 'fixture',
              serviceId: 'speech',
              validate: vi.fn(),
              synthesize,
            }),
          },
          resolveCredential: credential,
          createControlPlane: control,
        }
      )
      .catch((error: unknown) => error);
    expect(result).toMatchObject({ reason: 'tts_request_invalid' });
    expect(synthesize).not.toHaveBeenCalled();
    expect(credential).not.toHaveBeenCalled();
    expect(control).not.toHaveBeenCalled();
  });
  it.each(['byok', 'server', 'local'] as const)(
    'shares intent and result for %s with metering only for Server',
    async source => {
      const module = await load();
      const adapter = {
        providerId: 'fixture',
        serviceId: 'speech',
        estimateCharacters: () => 4,
        validate: vi.fn(),
        synthesize: vi.fn(async (_intent: unknown) => ({
          value: audio,
          usage: { unit: 'char' as const, quantity: 2 },
        })),
      };
      const registry = { resolve: () => adapter };
      const controlPlane = {
        reserve: vi.fn(async () => ({
          usageIntentId: 'intent',
          traceId: 'trace',
        })),
        authorize: vi.fn(async () => ({
          egressTicket: 'ticket',
          nonce: 'nonce',
          expiresAt: '2026-10-23T01:00:00Z',
          providerAuth: {
            delivery: 'headers' as const,
            headers: { Authorization: 'Bearer st-fixture' },
          },
        })),
        report: vi.fn(async () => ({ ok: true })),
        settle: vi.fn(async () => ({ ok: true })),
        cancel: vi.fn(async () => ({ ok: true })),
      };
      const credential = vi.fn(async () => ({
        credentialFields: { apiKey: 'user-key' },
        baseUrl: 'https://example.test/api/v1',
      }));
      const result = await module?.executeTtsSynthesis(
        {
          route: route(source),
          intent: { text: '你好' },
          requestKey: `speech-${source}`,
        },
        {
          registry,
          resolveCredential: credential,
          createControlPlane: () => controlPlane,
        }
      );
      expect(result?.value).toEqual(audio);
      expect(adapter.synthesize).toHaveBeenCalledOnce();
      expect(adapter.synthesize.mock.calls[0]).toEqual(
        expect.arrayContaining([expect.objectContaining({ text: '你好' })])
      );
      expect(controlPlane.reserve).toHaveBeenCalledTimes(
        source === 'server' ? 1 : 0
      );
      if (source === 'server') expect(controlPlane.reserve).toHaveBeenCalledWith(expect.objectContaining({ reserve: expect.objectContaining({ usageQuantity: 4 }) }), expect.anything());
      expect(credential).toHaveBeenCalledTimes(source === 'byok' ? 1 : 0);
    }
  );
  it('rejects empty input before credential, control-plane or provider calls', async () => {
    const module = await load();
    const resolveCredential = vi.fn();
    const createControlPlane = vi.fn();
    const synthesize = vi.fn();
    const outcome = await module
      ?.executeTtsSynthesis(
        { route: route('server'), intent: { text: ' ' }, requestKey: 'empty' },
        {
          registry: {
            resolve: () => ({
              providerId: 'fixture',
              serviceId: 'speech',
              validate: vi.fn(),
              synthesize,
            }),
          },
          resolveCredential,
          createControlPlane,
        }
      )
      .catch((error: unknown) => error);
    expect(outcome).toMatchObject({ reason: 'tts_text_required' });
    expect(synthesize).not.toHaveBeenCalled();
    expect(resolveCredential).not.toHaveBeenCalled();
    expect(createControlPlane).not.toHaveBeenCalled();
  });
  it('fails closed when a Server route has no platform control plane', async () => {
    const module = await load();
    const synthesize = vi.fn();
    const outcome = await module
      ?.executeTtsSynthesis(
        { route: route('server'), intent: { text: '题干' }, requestKey: 'no-control-plane' },
        {
          registry: {
            resolve: () => ({
              providerId: 'fixture',
              serviceId: 'speech',
              validate: vi.fn(),
              synthesize,
            }),
          },
          resolveCredential: vi.fn(),
        }
      )
      .catch((error: unknown) => error);
    expect(outcome).toBeInstanceOf(Error);
    expect(synthesize).not.toHaveBeenCalled();
  });
});

it('公共执行器将优先级传入 Adapter 上下文，仍不触发 Local 计费', async () => {
  const {executeTtsSynthesis} = await import('../ttsExecution');
  const synthesize = vi.fn(async () => ({value: audio}));
  const control = vi.fn();
  await executeTtsSynthesis({route: route('local'), intent: {text: '题干'}, requestKey: 'background', priority: 'background'}, {
    registry: {resolve: () => ({providerId: 'fixture', serviceId: 'speech', validate: vi.fn(), synthesize})}, resolveCredential: vi.fn(), createControlPlane: control,
  });
  expect(synthesize).toHaveBeenCalledWith({text: '题干'}, expect.objectContaining({priority: 'background'}));
  expect(control).not.toHaveBeenCalled();
});

describe('TTS provider result receipt', () => {
  /** 中文：公共边界向 Server 控制面提供的实时用量回执读取器。 */
  type ReceiptCapture = Parameters<
    NonNullable<TtsExecutionDependencies['createControlPlane']>
  >[0];

  /** 中文：Provider 鉴权边界的共享回归载荷，秘密仅留在 Preload 测试进程。 */
  type FixtureProviderAuth = {
    /** 中文：授权材料传递至协议请求的方式。 */
    delivery: 'headers' | 'query' | 'none';
    /** 中文：供应商协议解释的鉴权模式。 */
    authMode?: string;
    /** 中文：测试用短时请求头材料。 */
    headers?: Record<string, string>;
    /** 中文：测试用短时查询参数材料。 */
    query?: Record<string, string>;
    /** 中文：测试用 Provider 专属结构化凭据。 */
    credentials?: Record<string, unknown>;
  };

  const createServerControlPlane = (
    /** 中文：模拟控制面根据严格 Provider/operation schema 返回的鉴权材料。 */
    providerAuth: FixtureProviderAuth = {
      delivery: 'headers',
      headers: { Authorization: 'Bearer fixture' },
    }
  ) => ({
    reserve: vi.fn(async () => ({
      usageIntentId: 'intent',
      traceId: 'trace',
    })),
    authorize: vi.fn(async () => ({
      egressTicket: 'ticket',
      nonce: 'nonce',
      expiresAt: '2026-10-23T01:00:00Z',
      providerAuth,
    })),
    report: vi.fn(async () => ({ ok: true })),
    settle: vi.fn(async () => ({ ok: true })),
    cancel: vi.fn(async () => ({ ok: true })),
  });

  /** 中文：通过 Server 公共执行入口构造 TTS 结果回执测试夹具。 */
  const executeTtsSynthesisForTest = async (
    /** 中文：此次模拟请求所需的 Adapter、控制面和回执观察器。 */
    input: {
      /** 中文：返回标准结果或在合成后模拟音频交付失败的测试 Adapter。 */
      adapter: TtsProviderAdapter;
      /** 中文：隔离的 Server 控制面桩，不连接账户或实际计费服务。 */
      controlPlane: ReturnType<typeof createServerControlPlane>;
      /** 中文：捕获公共边界读取的用量与原生请求身份。 */
      onCapture: (capture: ReceiptCapture) => void;
    }
  ): Promise<unknown> => {
    const { executeTtsSynthesis } = await import('../ttsExecution');
    return executeTtsSynthesis(
      {
        route: route('server'),
        intent: { text: '两字' },
        requestKey: 'tts-receipt',
      },
      {
        registry: { resolve: () => input.adapter },
        resolveCredential: vi.fn(),
        createControlPlane: capture => {
          input.onCapture(capture);
          return input.controlPlane;
        },
      }
    );
  };

  it('uses successful result usage and provider request ID as the Server receipt', async () => {
    const controlPlane = createServerControlPlane();
    let receipt: ReceiptCapture | undefined;
    const adapter: TtsProviderAdapter = {
      providerId: 'fixture',
      serviceId: 'speech',
      validate: vi.fn(),
      synthesize: vi.fn(async () => ({
        value: audio,
        usage: { unit: 'char' as const, quantity: 7 },
        providerRequestId: 'native-request-7',
      })),
    };

    const result = await executeTtsSynthesisForTest({
      adapter,
      controlPlane,
      onCapture: capture => {
        receipt = capture;
      },
    });

    expect(receipt?.getUsage()).toEqual({ unit: 'char', quantity: 7 });
    expect(receipt?.getProviderRequestId()).toBe('native-request-7');
    expect(receipt?.getUsageSource()).toBe('provider_response');
    expect(result).toMatchObject({
      capabilityUsage: { unit: 'char', quantity: 7 },
      usageSource: 'provider',
    });
  });

  it.each([0, 7])(
    'keeps successful Provider quantity %i as an actual value',
    async (/** 中文：模拟 Provider 实报，覆盖零值和正值。 */ quantity) => {
      const controlPlane = createServerControlPlane();
      let receipt: ReceiptCapture | undefined;
      const adapter: TtsProviderAdapter = {
        providerId: 'fixture',
        serviceId: 'speech',
        validate: vi.fn(),
        synthesize: vi.fn(async () => ({
          value: audio,
          usage: { unit: 'char' as const, quantity },
        })),
      };

      await executeTtsSynthesisForTest({
        adapter,
        controlPlane,
        onCapture: capture => {
          receipt = capture;
        },
      });

      expect(receipt?.getUsage()).toEqual({ unit: 'char', quantity });
      expect(receipt?.getUsageSource()).toBe('provider_response');
    }
  );

  it('uses the explicit text-length estimate only when both receipt paths are empty', async () => {
    const controlPlane = createServerControlPlane();
    let receipt: ReceiptCapture | undefined;
    const adapter: TtsProviderAdapter = {
      providerId: 'fixture',
      serviceId: 'speech',
      validate: vi.fn(),
      synthesize: vi.fn(async () => ({ value: audio })),
    };

    const result = await executeTtsSynthesisForTest({
      adapter,
      controlPlane,
      onCapture: capture => {
        receipt = capture;
      },
    });

    expect(receipt?.getUsage()).toEqual({ unit: 'char', quantity: 2 });
    expect(receipt?.getUsageSource()).toBe('estimated');
    expect(result).toMatchObject({
      capabilityUsage: { unit: 'char', quantity: 2 },
      usageSource: 'estimated',
    });
  });

  it('preserves an early receipt when the successful result omits usage fields', async () => {
    const controlPlane = createServerControlPlane();
    let receipt: ReceiptCapture | undefined;
    const adapter: TtsProviderAdapter = {
      providerId: 'fixture',
      serviceId: 'speech',
      validate: vi.fn(),
      synthesize: vi.fn(async (_intent, context) => {
        context.onUsage(9, 'early-native-request');
        return { value: audio };
      }),
    };

    await executeTtsSynthesisForTest({
      adapter,
      controlPlane,
      onCapture: capture => {
        receipt = capture;
      },
    });

    expect(receipt?.getUsage()).toEqual({ unit: 'char', quantity: 9 });
    expect(receipt?.getProviderRequestId()).toBe('early-native-request');
  });

  it('retains an early receipt when audio delivery fails after synthesis', async () => {
    const controlPlane = createServerControlPlane();
    let receipt: ReceiptCapture | undefined;
    const adapter: TtsProviderAdapter = {
      providerId: 'fixture',
      serviceId: 'speech',
      validate: vi.fn(),
      synthesize: vi.fn(async (_intent, context) => {
        context.onUsage(11, 'charged-request');
        throw new Error('audio download failed');
      }),
    };

    await executeTtsSynthesisForTest({
      adapter,
      controlPlane,
      onCapture: capture => {
        receipt = capture;
      },
    }).catch(() => undefined);

    expect(receipt?.getUsage()).toEqual({ unit: 'char', quantity: 11 });
    expect(receipt?.getProviderRequestId()).toBe('charged-request');
    expect(receipt?.getUsageSource()).toBe('provider_response');
  });

  it('passes complete query and structured Server authorization to the Provider Adapter', async () => {
    const providerAuth: FixtureProviderAuth = {
      delivery: 'query',
      authMode: 'fixture-signed-query-v1',
      query: { token: 'short-lived-token', 'x-egress-ticket': 'ticket' },
      credentials: { accountId: 'temporary-account', signature: 'temporary-signature' },
    };
    const controlPlane = createServerControlPlane(providerAuth);
    let adapterContext: unknown;
    const adapter: TtsProviderAdapter = {
      providerId: 'fixture',
      serviceId: 'speech',
      validate: vi.fn(),
      synthesize: vi.fn(async (_intent, context) => {
        adapterContext = context;
        return { value: audio };
      }),
    };

    await executeTtsSynthesisForTest({
      adapter,
      controlPlane,
      onCapture: vi.fn(),
    });

    expect(adapterContext).toMatchObject({
      authentication: { source: 'server', providerAuth },
    });
  });

  it('passes all declared BYOK fields to the Adapter without flattening them into generic headers', async () => {
    const { executeTtsSynthesis } = await import('../ttsExecution');
    let adapterContext: unknown;
    const adapter: TtsProviderAdapter = {
      providerId: 'fixture',
      serviceId: 'speech',
      validate: vi.fn(),
      synthesize: vi.fn(async (_intent, context) => {
        adapterContext = context;
        return { value: audio };
      }),
    };

    await executeTtsSynthesis(
      {
        route: route('byok'),
        intent: { text: '你好' },
        requestKey: 'multi-field-byok',
      },
      {
        registry: { resolve: () => adapter },
        resolveCredential: vi.fn(async () => ({
          baseUrl: 'https://fixture.example/v1',
          credentialFields: {
            keyId: 'fixture-key-id',
            signingSecret: 'fixture-signing-secret',
          },
        })),
      }
    );

    expect(adapterContext).toMatchObject({
      authentication: {
        source: 'byok',
        credentialFields: {
          keyId: 'fixture-key-id',
          signingSecret: 'fixture-signing-secret',
        },
      },
    });
  });
});

/**
 * File Size and Split Recommendation
 * 中文：测试文件超过 300 行，包含结果回执与来源认证 handoff 场景；后续可按执行生命周期和 Provider 认证上下文拆分。本轮保留同一执行夹具以验证组合行为。
 */
