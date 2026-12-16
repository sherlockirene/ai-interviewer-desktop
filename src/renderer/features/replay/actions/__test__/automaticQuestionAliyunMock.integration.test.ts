// 中文：真实 WAV 经自动轮次、阿里云 STT Mock、阿里云 AI Mock 和隔离账本。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';
import { createControlPlaneClient } from 'preload/controlPlane/client/controlPlaneClient';
import { createGenerateAiTaskInternal } from 'preload/ai/request/aiTaskExecution';
import { resolveAiTaskSelection } from 'preload/ai/request/aiTaskSelection';
import { createAiCapabilityRuntime } from 'preload/ai/aiCapabilityRuntime';
import { createDevMockSttServerSessionFactory } from 'preload/ai/request/stt/devMockSttServerSession';
import { createDevMockSttWebSocketStreamingAdapter } from 'preload/ai/request/stt/devMockSttWebSocketAdapter';
import type { DevMockSttWebSocket } from 'preload/ai/request/stt/devMockSttWebSocketProtocol';
import { createSttProviderRegistry } from 'preload/ai/request/stt/sttProviderRegistry';
import type { AudioChunk } from 'shared/audio/types';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import { createAutomaticQuestionSession } from 'renderer/application/flows/stt/automaticQuestionSession';
import { createSttStreamingSessionRuntime } from 'preload/stt/orchestration/streaming/streamingSessionRuntime';
import { describe, expect, it, vi } from 'vitest';

/** 中文：本机 Mock 登录回执，仅包含测试用户和会话标识。 */
type MockLoginResponse = {
  /** 中文：本机 Mock 账户的内部用户标识。 */
  user: {
    /** 中文：测试账户的内部用户标识。 */
    id: string;
  };
  /** 中文：当前 Mock 登录会话标识。 */
  sessionId: string;
  /** 中文：只用于该隔离测试 API 的访问令牌。 */
  accessToken: string;
  /** 中文：只用于该隔离测试会话的刷新令牌。 */
  refreshToken: string;
};

/** 中文：本机隔离验收账户的套餐信息。 */
type MockAccountProfile = {
  /** 中文：当前账户可用的计费套餐标识。 */
  planId: string;
};

/** 中文：阿里云 Mock Provider 的本机服务端点与模型列表。 */
type MockAiProviderConfig = {
  /** 中文：DashScope 原生 API 的本机 Mock 地址。 */
  nativeUrl?: string;
  /** 中文：DashScope 兼容模式 API 的本机 Mock 地址。 */
  url?: string;
  /** 中文：服务端允许测试使用的 Mock 模型 ID。 */
  allowedModels?: string[];
};

/** 中文：阿里云 Mock 的 Server 能力配置快照。 */
type MockAiProviderResponse = {
  /** 中文：测试账户按 AI 能力域读取的 Mock Provider 配置。 */
  providersByDomain: {
    /** 中文：当前 Server AI Provider 配置目录。 */
    ai: {
      /** 中文：服务端返回的 Provider ID 到连接配置映射。 */
      providerConfigs: Record<string, MockAiProviderConfig>;
    };
  };
};

/** 中文：控制面结算链路的无敏感字段观察结果。 */
type ControlPlaneObservation = {
  /** 中文：控制面报告或结算接口的路径。 */
  path: string;
  /** 中文：本机隔离 API 返回的 HTTP 状态码。 */
  status: number;
  /** 中文：控制面请求体中的 Provider 身份。 */
  providerId?: string;
  /** 中文：结算接口确认扣除的本地模拟点数。 */
  settledAmount?: number;
  /** 中文：报告中的总 token 数。 */
  usageQuantity?: number;
  /** 中文：报告中的输入 token 数。 */
  usageInputQuantity?: number;
  /** 中文：报告中的输出 token 数。 */
  usageOutputQuantity?: number;
};

/** 中文：记录 AI Mock 请求在 Fetch 边界上的并发时序。 */
type AiMockFetchTimelineEvent = {
  /** 中文：同一次验收中 AI Mock 请求的 1-based 顺序号。 */
  requestNumber: number;
  /** 中文：请求开始或响应交付给 Provider Adapter 的阶段。 */
  phase: 'started' | 'response-delivered';
};

const apiUrl = process.env.LOCAL_MOCK_API_URL ?? '';
const enabled = process.env.RUN_LOCAL_MOCK_ACCEPTANCE === '1';
const mockAccountEmail = process.env.LOCAL_MOCK_TEST_EMAIL ?? '';
const mockAccountPassword = process.env.LOCAL_MOCK_TEST_PASSWORD ?? '';

describe.skipIf(!enabled)('隔离阿里云 Mock 自动提问全链路', () => {
  it('真实 WAV 自动分为两题并经 Server AI Mock 完成计费收口', async () => {
    expect(apiUrl, '请设置本机 Mock API 地址').not.toBe('');
    expect(mockAccountEmail, '请显式指定隔离测试账户').not.toBe('');
    expect(mockAccountPassword, '请显式指定隔离测试账户密码').not.toBe('');
    const apiOrigin = new URL(apiUrl).origin;
    expect(apiOrigin).toMatch(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);

    const loginResponse = await fetch(`${apiOrigin}/auth/login/password`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-device-id': 'aliyun-mock-full-chain',
      },
      body: JSON.stringify({
        email: mockAccountEmail,
        password: mockAccountPassword,
      }),
    });
    expect(loginResponse.status).toBe(200);
    const auth = (await loginResponse.json()) as MockLoginResponse;
    const headers = {
      Authorization: `Bearer ${auth.accessToken}`,
      'x-device-id': 'aliyun-mock-full-chain',
    };
    const accountResponse = await fetch(`${apiOrigin}/me`, { headers });
    expect(accountResponse.status).toBe(200);
    const account = (await accountResponse.json()) as MockAccountProfile;
    expect(
      account.planId,
      '两道并发 AI 请求和一条 STT 会话需要 Pro 并发额度'
    ).toBe('pro');
    const providersResponse = await fetch(`${apiOrigin}/me/providers`, {
      headers,
    });
    expect(providersResponse.status).toBe(200);
    const providerSnapshot =
      (await providersResponse.json()) as MockAiProviderResponse;
    const aliyunMock =
      providerSnapshot.providersByDomain.ai.providerConfigs['aliyun-mock'];
    expect(aliyunMock?.nativeUrl).toBe(
      'http://127.0.0.1:8788/mock/dashscope/api/v1'
    );
    expect(aliyunMock?.allowedModels).toContain('qwen-flash-mock');

    const authStore = createAuthSessionStore();
    authStore.setAuthenticated({
      userId: auth.user.id,
      sessionId: auth.sessionId,
      deviceId: 'aliyun-mock-full-chain',
      accessToken: auth.accessToken,
      refreshToken: auth.refreshToken,
      lastAuthAt: Date.now(),
    });
    const controlPlaneClient = createControlPlaneClient({
      authStore,
      refreshSessionOnce: async () => undefined,
    });
    const aiRuntime = createAiCapabilityRuntime();
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun-mock',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-flash-mock',
      validation: 'valid',
    });
    const aiSelection = await resolveAiTaskSelection(
      {
        aiAvailableProviders: ['aliyun-mock'],
        aiServerManagedProviders: ['aliyun-mock'],
        providerSourceByDomain: { ai: { 'aliyun-mock': 'server' } },
        selectedModelByDomain: { ai: { 'aliyun-mock': 'qwen-flash-mock' } },
        providerConfigs: {
          'aliyun-mock': {
            baseUrl: aliyunMock.nativeUrl,
            model: 'qwen-flash-mock',
          },
        },
        capabilityBindingsById: { [binding.bindingId]: binding },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: binding.bindingId,
            modelId: 'qwen-flash-mock',
          },
        },
      },
      { providerRegistry: aiRuntime.llmProviderRegistry }
    );
    expect(aiSelection.route.requestUrl).toContain(
      '127.0.0.1:8788/mock/dashscope'
    );

    const generateAiTask = createGenerateAiTaskInternal({
      authStore,
      controlPlaneClient,
      reserveApiBaseUrl: apiOrigin,
      reserveAmount: 50,
      requestState: { requestsByScope: {} },
    });
    const sttRegistry = createSttProviderRegistry([
      {
        providerId: 'aliyun-stt-mock',
        services: [
          {
            providerId: 'aliyun-stt-mock',
            serviceId: 'aliyun-streaming-mock',
            executionKind: 'streaming',
            supportedSources: ['server'],
            serverBillingKind: 'per_session_duration',
            capability: getSttServiceCapability(
              'aliyun-stt-mock',
              'aliyun-streaming-mock'
            ),
            streamingAdapter: createDevMockSttWebSocketStreamingAdapter({
              createWebSocket: url => {
                expect(new URL(url).origin).toBe('ws://127.0.0.1:8788');
                return new WebSocket(url) as unknown as DevMockSttWebSocket;
              },
            }),
            serverSessionFactory: createDevMockSttServerSessionFactory({
              reserveApiBaseUrl: apiOrigin,
              reserveAmount: 60,
              reserveExpiresInSeconds: 300,
              authStore,
              controlPlaneClient,
            }),
          },
        ],
      },
    ]);
    const route = {
      domain: 'stt' as const,
      providerId: 'aliyun-stt-mock',
      serviceId: 'aliyun-streaming-mock',
      executionKind: 'streaming' as const,
      mode: 'continuous_stream' as const,
      audioSource: 'audio_device' as const,
      source: 'server' as const,
      model: 'paraformer-stream-mock',
      selectionKey:
        'stt:aliyun-stt-mock:server:paraformer-stream-mock:aliyun-streaming-mock',
      fallbackReason: null,
    };
    let onAudio: ((chunk: AudioChunk) => void) | undefined;
    const audioInput = {
      onData: (listener: (chunk: AudioChunk) => void) => {
        onAudio = listener;
      },
      offData: () => {
        onAudio = undefined;
      },
      start: async () => undefined,
      stop: async () => undefined,
      flushPendingAudio: async () => undefined,
    };
    const sttRuntime = createSttStreamingSessionRuntime({
      audioInput,
      audioConfig: { mode: 'device' },
      request: {
        requestId: 'aliyun-mock-automatic-question',
        scopeKey: 'aliyun-mock-automatic-question',
        sessionId: 'aliyun-mock-automatic-question',
        mode: 'continuous_stream',
        route,
      },
      sessionContext: {
        route,
        scopeKey: 'aliyun-mock-automatic-question',
        sessionId: 'aliyun-mock-automatic-question',
        generation: 1,
      },
      dependencies: { registry: sttRegistry },
      onEvent: () => undefined,
    });

    const controlPlaneObservations: ControlPlaneObservation[] = [];
    const aiMockFetchTimeline: AiMockFetchTimelineEvent[] = [];
    const originalFetch = globalThis.fetch;
    let secondAiRequestStarted = false;
    let releaseFirstAiResponse: (() => void) | undefined;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        const isAliyunMockAiRequest = url.includes(
          '/mock/dashscope/api/v1/services/aigc/multimodal-generation/generation'
        );
        const requestNumber = isAliyunMockAiRequest
          ? aiMockFetchTimeline.filter(event => event.phase === 'started')
              .length + 1
          : undefined;
        if (requestNumber !== undefined) {
          aiMockFetchTimeline.push({ requestNumber, phase: 'started' });
          if (requestNumber === 2) {
            secondAiRequestStarted = true;
            releaseFirstAiResponse?.();
          }
        }

        const response = await originalFetch(input, init);
        if (requestNumber === 1) {
          await new Promise<void>(resolveGate => {
            if (secondAiRequestStarted) {
              resolveGate();
              return;
            }
            let timeoutId: ReturnType<typeof setTimeout>;
            const finishGate = () => {
              clearTimeout(timeoutId);
              releaseFirstAiResponse = undefined;
              resolveGate();
            };
            timeoutId = setTimeout(finishGate, 10000);
            releaseFirstAiResponse = finishGate;
          });
        }
        if (requestNumber !== undefined) {
          aiMockFetchTimeline.push({
            requestNumber,
            phase: 'response-delivered',
          });
        }
        if (
          url === `${apiOrigin}/egress/report` ||
          url === `${apiOrigin}/usage/settle`
        ) {
          const requestBody =
            typeof init?.body === 'string'
              ? (JSON.parse(init.body) as {
                  /** 中文：Egress 报告使用的 Provider 字段名。 */
                  providerId?: string;
                  /** 中文：Settlement 请求使用的 Provider 字段名。 */
                  provider?: string;
                  /** 中文：报告/结算一致的规范化用量摘要。 */
                  usage?: {
                    /** 中文：本次请求的总 token 数。 */
                    quantity?: number;
                    /** 中文：本次请求的输入 token 数。 */
                    inputQuantity?: number;
                    /** 中文：本次请求的输出 token 数。 */
                    outputQuantity?: number;
                  };
                })
              : {};
          const body = await response
            .clone()
            .json()
            .catch(() => ({})) as { settledAmount?: number };
          controlPlaneObservations.push({
            path: new URL(url).pathname,
            status: response.status,
            providerId: requestBody.providerId ?? requestBody.provider,
            settledAmount: body.settledAmount,
            usageQuantity: requestBody.usage?.quantity,
            usageInputQuantity: requestBody.usage?.inputQuantity,
            usageOutputQuantity: requestBody.usage?.outputQuantity,
          });
        }
        return response;
      });

    const finalizedQuestions: string[] = [];
    const generatedAnswers: Array<{ question: string; answer: string }> = [];
    const generatedAiUsage: Array<{
      /** 中文：Preload 最终返回的总 token 数。 */
      quantity?: number;
      /** 中文：Preload 最终返回的输入 token 数。 */
      inputQuantity?: number;
      /** 中文：Preload 最终返回的输出 token 数。 */
      outputQuantity?: number;
    }> = [];
    let onSpeech: ((speech: boolean) => void) | undefined;
    const automaticSession = createAutomaticQuestionSession({
      silenceMs: 2000,
      now: () => Date.now(),
      subscribe: listener => {
        onSpeech = listener;
        return () => {
          onSpeech = undefined;
        };
      },
      submit: async () => {
        const turn = await sttRuntime.finalizeCurrentTurn();
        if (!turn?.text.trim()) return false;
        finalizedQuestions.push(turn.text);
        const aiResult = await generateAiTask(
          {
            question: turn.text,
            requestMeta: {
              /** 中文：模拟每道正式问题卡独立的 AI 取消作用域。 */
              scopeKey: `automatic-question:${finalizedQuestions.length}`,
            },
          },
          {
            mode: 'stream',
            onStreamEvent: () => undefined,
            selection: aiSelection,
          }
        );
        generatedAiUsage.push({
          quantity: aiResult.usage?.quantity,
          inputQuantity: aiResult.usage?.inputQuantity,
          outputQuantity: aiResult.usage?.outputQuantity,
        });
        generatedAnswers.push({
          question: turn.text,
          answer: aiResult.rawText,
        });
        return true;
      },
    });

    const observations: ControlPlaneObservation[] = controlPlaneObservations;
    await sttRuntime.start();
    automaticSession.start();
    try {
      const wav = readFileSync(
        resolve(
          process.cwd(),
          'docs/manual-acceptance/automatic-question-turn/03-two-questions.wav'
        )
      );
      const dataOffset = wav.indexOf(Buffer.from('data'));
      expect(dataOffset).toBeGreaterThan(0);
      const pcm = wav.subarray(
        dataOffset + 8,
        dataOffset + 8 + wav.readUInt32LE(dataOffset + 4)
      );
      const samplesPerChunk = 1600;
      const bytesPerSample = 2;
      for (
        let sampleOffset = 0;
        sampleOffset < pcm.length / bytesPerSample;
        sampleOffset += samplesPerChunk
      ) {
        const sampleCount = Math.min(
          samplesPerChunk,
          pcm.length / bytesPerSample - sampleOffset
        );
        const samples = new Int16Array(sampleCount);
        let squareTotal = 0;
        for (let index = 0; index < sampleCount; index += 1) {
          const sample = pcm.readInt16LE(
            (sampleOffset + index) * bytesPerSample
          );
          samples[index] = sample;
          squareTotal += sample * sample;
        }
        const rms = Math.sqrt(squareTotal / sampleCount) / 32768;
        onAudio?.({
          format: { sampleRate: 16000, channels: 1, bitDepth: 16 },
          data: samples,
          timestamp: Date.now(),
          source: 'device',
        });
        onSpeech?.(rms > 0.015);
        await new Promise<void>(resolveDelay => setTimeout(resolveDelay, 100));
      }

      await vi.waitFor(
        () => {
          expect(finalizedQuestions).toHaveLength(2);
          expect(generatedAnswers).toHaveLength(2);
        },
        { timeout: 15000, interval: 100 }
      );
      expect(finalizedQuestions).toEqual([
        '模拟第1段内容',
        '模拟第2段内容',
      ]);
      expect(generatedAnswers.map(item => item.question)).toEqual(
        finalizedQuestions
      );
      expect(generatedAnswers[0]?.answer).toContain('模拟第1段');
      expect(generatedAnswers[1]?.answer).toContain('模拟第2段');
      expect(
        aiMockFetchTimeline.filter(event => event.phase === 'started')
      ).toHaveLength(2);
      const secondAiRequestStartedIndex = aiMockFetchTimeline.findIndex(
        event => event.requestNumber === 2 && event.phase === 'started'
      );
      const firstAiResponseDeliveredIndex = aiMockFetchTimeline.findIndex(
        event => event.requestNumber === 1 && event.phase === 'response-delivered'
      );
      expect(secondAiRequestStartedIndex).toBeGreaterThanOrEqual(0);
      expect(firstAiResponseDeliveredIndex).toBeGreaterThan(
        secondAiRequestStartedIndex
      );
      automaticSession.stop();
      await sttRuntime.stop();
      await vi.waitFor(
        () => {
          const reports = observations.filter(
            item => item.path === '/egress/report' && item.status === 200
          );
          const settles = observations.filter(
            item => item.path === '/usage/settle' && item.status === 200
          );
          expect(reports).toHaveLength(3);
          expect(settles).toHaveLength(3);
        },
        { timeout: 15000, interval: 100 }
      );
      const settledProviderIds = observations
        .filter(item => item.path === '/usage/settle' && item.status === 200)
        .map(item => item.providerId)
        .sort();
      expect(settledProviderIds).toEqual([
        'aliyun-mock',
        'aliyun-mock',
        'aliyun-stt-mock',
      ]);
      const settledItems = observations.filter(
        item => item.path === '/usage/settle' && item.status === 200
      );
      expect(
        settledItems.every(
          item =>
            typeof item.settledAmount === 'number' && item.settledAmount >= 0
        )
      ).toBe(true);
      expect(
        settledItems.find(item => item.providerId === 'aliyun-stt-mock')
          ?.settledAmount
      ).toBeGreaterThan(0);
      const aiReports = observations.filter(
        item =>
          item.path === '/egress/report' &&
          item.status === 200 &&
          item.providerId === 'aliyun-mock'
      );
      expect(aiReports).toHaveLength(2);
      expect(generatedAiUsage).toHaveLength(2);
      for (const report of aiReports) {
        expect(report.usageQuantity).toBe(
          (report.usageInputQuantity ?? 0) +
            (report.usageOutputQuantity ?? 0)
        );
      }
      expect(generatedAiUsage).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ quantity: 133 }),
          expect.objectContaining({ quantity: 133 }),
        ])
      );
    } finally {
      automaticSession.stop();
      if (sttRuntime.isActive()) await sttRuntime.stop();
      fetchSpy.mockRestore();
    }
  }, 60000);
});
