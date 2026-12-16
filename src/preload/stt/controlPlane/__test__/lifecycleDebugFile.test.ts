import { ipcRenderer } from 'electron';
import { mkdtemp, readFile as readFileBytes, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTencentSttAdapter } from '../../../ai/request/stt/tencentSttAdapter';
import { createSttProviderRegistry } from '../../../ai/request/stt/sttProviderRegistry';
import { getSttProviderCapability } from 'shared/stt/providerCapabilities';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { createSttBatchClient } from '../../orchestration/batch/infra/client';
import { createBoundAudioFileTranscriptionRuntime } from '../../runtime/replay/boundAudioFileTranscription';
import { createTencentServerExecution } from '../lifecycle';

const reserveMock = vi.fn();
const authorizeMock = vi.fn();
const reportMock = vi.fn();
const settleMock = vi.fn();
const cancelMock = vi.fn();
const transcribeMock = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('preload/controlPlane/metered/meteredControlPlaneAdapter', () => ({
  createMeteredControlPlaneAdapter: () => ({
    reserve: reserveMock,
    authorize: authorizeMock,
    report: reportMock,
    settle: settleMock,
    cancel: cancelMock,
  }),
}));

const createAudioInput = () => ({
  audio: new Uint8Array(32044),
  mimeType: 'audio/wav' as const,
  format: {
    sampleRate: 16000,
    channels: 1,
    bitDepth: 16 as const,
  },
  source: 'system' as const,
});

/** 中文：生成最小合法 WAV，验证保存音频入口实际读取文件而不是直接消费内存音频。 */
const createSavedWav = (): Uint8Array =>
  new Uint8Array([
    82, 73, 70, 70, 36, 0, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32,
    16, 0, 0, 0, 1, 0, 1, 0, 128, 62, 0, 0, 0, 125, 0, 0, 2, 0, 16, 0,
    100, 97, 116, 97, 0, 0, 0, 0,
  ]);

const tempCredential = {
  tmpSecretId: 'tmp-id',
  tmpSecretKey: 'tmp-key',
  token: 'tmp-token',
  expiredAt: '2026-06-10T00:01:00.000Z',
  service: 'asr' as const,
  region: 'ap-shanghai',
  endpoint: 'asr.tencentcloudapi.com',
  action: 'SentenceRecognition',
  version: '2019-06-14',
};

/** 中文：控制面测试使用的 Tencent Server 冻结路由。 */
const tencentServerRoute: SttCapabilityRoute = Object.freeze({
  /** 中文：测试路由固定属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：本次测试选择 Tencent Provider。 */
  providerId: 'tencent-asr',
  /** 中文：本次测试选择 Tencent 一句话服务。 */
  serviceId: 'tencent-sentence',
  /** 中文：Tencent 一句话服务采用单次执行形态。 */
  executionKind: 'unary',
  /** 中文：控制面测试使用已保存的录音作为音频来源。 */
  audioSource: 'recording',
  /** 中文：本次测试验证 Server 计费控制面。 */
  source: 'server',
  /** 中文：本次测试使用句窗提交模式。 */
  mode: 'sentence_window_commit',
  /** 中文：Tencent 句级识别模型。 */
  model: 'SentenceRecognition',
  /** 中文：测试路由的稳定选择身份。 */
  selectionKey: 'stt:tencent-asr:server:SentenceRecognition',
  /** 中文：测试不模拟设置阶段自动降级。 */
  fallbackReason: null,
});

describe('Tencent STT 公共执行 Debug 文件', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NODE_ENV', 'development');
    reserveMock.mockResolvedValue({
      usageIntentId: 'usage-1',
      traceId: 'trace-1',
    });
    authorizeMock.mockResolvedValue({
      egressTicket: 'ticket-1',
      nonce: 'nonce-1',
      expiresAt: '2026-06-10T00:01:00.000Z',
      providerAuth: {
        delivery: 'none',
        authMode: 'tencent_tc3_temp',
        credentials: { tencentTemp: tempCredential },
      },
    });
    reportMock.mockResolvedValue({ ok: true });
    settleMock.mockResolvedValue({ ok: true });
    cancelMock.mockResolvedValue({ ok: true });
    transcribeMock.mockResolvedValue({
      text: 'hello',
      providerRequestId: 'provider-1',
      usageSeconds: 1,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('writes sanitized STT request lifecycle details in development mode', async () => {
    const registry = createSttProviderRegistry([
      {
        /** 中文：测试注册描述固定 Tencent Provider 标识。 */
        providerId: 'tencent-asr',
        services: [
          {
            /** 中文：测试 Service 固定 Tencent 句窗标识。 */
            providerId: 'tencent-asr',
            serviceId: 'tencent-sentence',
            /** 中文：Tencent 句窗通过单次适配器执行。 */
            executionKind: 'unary',
            /** 中文：测试 Service 允许 BYOK 和 Server 来源。 */
            supportedSources: ['byok', 'server'],
            /** 中文：Tencent Server 按单次句窗请求计费。 */
            serverBillingKind: 'per_request',
            /** 中文：测试 Service 复用 Tencent 能力元数据。 */
            capability: getSttProviderCapability('tencent-asr').services[0]!,
            /** 中文：测试注入 Provider，避免依赖真实 Tencent 网络请求。 */
            adapter: createTencentSttAdapter({
              createProvider: () => ({
                transcribe: transcribeMock,
              }),
            }),
            /** 中文：测试 Service 声明 Server 执行工厂，满足公共 Registry 装配契约。 */
            serverExecutionFactory: {
              /** 中文：测试工厂与 Tencent Service 归属同一 Provider。 */
              providerId: 'tencent-asr',
              /** 中文：测试工厂只装配公共 Server 执行依赖。 */
              create: vi.fn(input => createTencentServerExecution(input)),
            },
          },
        ],
      },
    ]);

    const client = createSttBatchClient({
      /** 中文：公共 Batch 入口消费设置层冻结的 Tencent Server 路由。 */
      executionRoute: tencentServerRoute,
      /** 中文：测试注入只返回控制面替身的 Registry。 */
      registry,
      /** 中文：测试控制面地址。 */
      reserveApiBaseUrl: 'http://127.0.0.1:8787',
      /** 中文：测试预留金额。 */
      reserveAmount: 1,
      /** 中文：测试预留有效期。 */
      reserveExpiresInSeconds: 60,
    });
    await client.transcribe(createAudioInput(), {
      /** 中文：稳定请求标识用于 Debug 和计费幂等关联。 */
      requestId: 'stt-debug-request-1',
    });

    expect(ipcRenderer.invoke).toHaveBeenCalledTimes(1);
    const [channel, filename, payload] = vi.mocked(ipcRenderer.invoke).mock
      .calls[0];
    expect(channel).toBe('ai:writeDebugFile');
    expect(filename).toMatch(/^stt-request-.*\.json$/);
    expect(payload).toMatchObject({
      providerId: 'real-tencent-asr',
      operation: 'onesentence',
      usageIntentId: 'usage-1',
      traceId: 'trace-1',
      providerRequestId: 'provider-1',
      stages: expect.arrayContaining([
        expect.objectContaining({ stage: 'reserve' }),
        expect.objectContaining({ stage: 'authorize' }),
        expect.objectContaining({ stage: 'provider_call' }),
        expect.objectContaining({ stage: 'report' }),
        expect.objectContaining({ stage: 'settle' }),
      ]),
    });
    expect(JSON.stringify(payload)).not.toContain('tmp-key');
    expect(JSON.stringify(payload)).not.toContain('tmp-token');
  });

  it('从真实保存 WAV 经过公共入口完成 Tencent Server 计费收口', async () => {
    const recordingDirectory = await mkdtemp(
      join(tmpdir(), 'ai-interviewer-tencent-stt-')
    );
    const recordingPath = join(recordingDirectory, 'answer.wav');
    await writeFile(recordingPath, createSavedWav());

    try {
      transcribeMock.mockResolvedValue({
        text: '保存音频的完整腾讯云结果',
        providerRequestId: 'provider-file-1',
        usageSeconds: 1,
      });

      /** 中文：组合测试使用真实 Tencent Adapter，外部腾讯网络由 Provider 构造器替身隔离。 */
      const registry = createSttProviderRegistry([
        {
          /** 中文：测试注册固定 Tencent Provider。 */
          providerId: 'tencent-asr',
          services: [
            {
              /** 中文：保存音频使用 Tencent 一句话 Service。 */
              providerId: 'tencent-asr',
              serviceId: 'tencent-sentence',
              /** 中文：腾讯一句话识别通过公共 unary 执行形态。 */
              executionKind: 'unary',
              /** 中文：Service 来源集合必须与 Tencent 能力声明保持一致。 */
              supportedSources: ['byok', 'server'],
              serverBillingKind: 'per_request',
              capability: getSttProviderCapability('tencent-asr').services[0]!,
              /** 中文：真实 Adapter 只替换底层腾讯请求，不替换公共执行器。 */
              adapter: createTencentSttAdapter({
                createProvider: () => ({
                  transcribe: transcribeMock,
                }),
              }),
              /** 中文：Server 工厂只装配腾讯控制面策略。 */
              serverExecutionFactory: {
                providerId: 'tencent-asr',
                create: input => createTencentServerExecution(input),
              },
            },
          ],
        },
      ]);

      const createUnaryClient = vi.fn(
        (input: {
          route: SttCapabilityRoute<string>;
          signal: AbortSignal;
          language?: string;
        }) =>
          createSttBatchClient({
            /** 中文：保存音频 runtime 冻结的路由直接进入公共 Batch 入口。 */
            executionRoute: input.route,
            registry,
            language: input.language,
            signal: input.signal,
            reserveApiBaseUrl: 'http://127.0.0.1:8787',
            reserveAmount: 1,
            reserveExpiresInSeconds: 60,
          })
      );

      const runtime = createBoundAudioFileTranscriptionRuntime({
        /** 中文：组合测试使用同一份显式 STT Registry。 */
        providerRegistry: registry,
        /** 中文：读取真实临时 WAV，验证公共文件入口和格式解析。 */
        readFile: async storageRef =>
          new Uint8Array(await readFileBytes(storageRef)),
        createUnaryClient,
      });

      const result = await runtime.transcribe({
        requestId: 'tencent-saved-file-1',
        storageRef: recordingPath,
        language: 'zh-CN',
        /** 中文：业务只提供冻结路由，不感知 Tencent 文件协议和计费细节。 */
        route: {
          ...tencentServerRoute,
          selectionKey: 'stt:tencent-asr:server:SentenceRecognition:recording',
        },
      });

      expect(result).toEqual({
        requestId: 'tencent-saved-file-1',
        text: '保存音频的完整腾讯云结果',
      });
      expect(createUnaryClient).toHaveBeenCalledOnce();
      expect(transcribeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          audio: expect.any(Uint8Array),
          audioSource: 'recording',
          mimeType: 'audio/wav',
          format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        })
      );
      expect(reserveMock).toHaveBeenCalledOnce();
      expect(authorizeMock).toHaveBeenCalledOnce();
      expect(reportMock).toHaveBeenCalledOnce();
      expect(settleMock).toHaveBeenCalledOnce();
    } finally {
      await rm(recordingDirectory, { recursive: true, force: true });
    }
  });
});
