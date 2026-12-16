import { describe, expect, it, vi } from 'vitest';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type { SttAudioInput } from 'shared/stt/types';
import type { SttProviderAdapter } from '../stt/sttProviderAdapter';
import type {
  SttServerExecutionFactory,
  SttServiceDefinition,
  SttServiceResolver,
} from '../stt/sttProviderRegistry';
import type { SttServerExecution } from '../stt/sttExecutionTypes';
import { createSttBatchClient } from '../../../stt/orchestration/batch/infra/client';

const executeSttTranscriptionMock = vi.hoisted(() =>
  vi.fn(async () => ({
    /** 中文：模拟公共 unary 执行器返回的统一 STT 结果。 */
    value: { text: 'shared-server-result' },
  }))
);
const resolveSttExecutionServiceMock = vi.hoisted(() => vi.fn());

vi.mock('../stt/sttTranscriptionExecution', () => ({
  executeSttTranscription: executeSttTranscriptionMock,
}));

vi.mock('../stt/sttExecutionServiceResolver', () => ({
  resolveSttExecutionService: resolveSttExecutionServiceMock,
}));

const audio: SttAudioInput = {
  /** 中文：测试输入只验证公共入口接线，不发送真实音频。 */
  audio: new Uint8Array([1, 2, 3]),
  /** 中文：测试音频采用公共 WAV 格式描述。 */
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  /** 中文：Batch 公共入口接收的音频媒体类型。 */
  mimeType: 'audio/wav',
  /** 中文：测试音频来自设备采集。 */
  source: 'device',
};

const route: SttCapabilityRoute<string> = Object.freeze({
  /** 中文：测试路由属于 STT 能力域。 */
  domain: 'stt',
  /** 中文：测试使用未来 Server Provider。 */
  providerId: 'future-server',
  /** 中文：测试 Server unary Service 的稳定标识。 */
  serviceId: 'future-server-window',
  /** 中文：Server 一句话识别采用公共 unary 形态。 */
  executionKind: 'unary',
  /** 中文：该请求必须进入 Server 公共计费生命周期。 */
  source: 'server',
  /** 中文：测试使用句窗提交模式。 */
  mode: 'sentence_window_commit',
  /** 中文：Server 文件测试使用保存音频来源。 */
  audioSource: 'recording',
  /** 中文：测试 Server 模型标识。 */
  model: 'future-model',
  /** 中文：测试路由的稳定选择身份。 */
  selectionKey: 'stt:future-server:server:future-model:future-server-window',
  /** 中文：测试不模拟设置阶段自动降级。 */
  fallbackReason: null,
});

describe('STT Server unary 公共入口', () => {
  it('Server 工厂只提供公共执行依赖，Batch 仍唯一调用公共 unary 执行器', async () => {
    const serverExecution = {} as SttServerExecution;
    const serverExecutionFactory: SttServerExecutionFactory = {
      /** 中文：测试工厂归属冻结路由中的 Server Provider。 */
      providerId: 'future-server',
      /** 中文：测试工厂返回公共执行器需要的计费控制依赖。 */
      create: vi.fn(() => serverExecution),
    };
    const adapter: SttProviderAdapter = {
      /** 中文：Provider Adapter 只用于证明 Batch 不创建第二条执行路径。 */
      providerId: 'future-server',
      transcribe: vi.fn(),
    };
    const service = {
      /** 中文：测试 Service 归属未来 Server Provider。 */
      providerId: 'future-server',
      /** 中文：测试 Service 使用单次执行形态。 */
      serviceId: 'future-server-window',
      /** 中文：测试 Server Service 采用公共 unary 形态。 */
      executionKind: 'unary' as const,
      /** 中文：测试 Service 只允许 Server 来源。 */
      supportedSources: ['server'] as const,
      /** 中文：测试 Server unary 按请求计费。 */
      serverBillingKind: 'per_request' as const,
      /** 中文：最小能力描述只服务于公共入口接线断言。 */
      capability: {
        serviceId: 'future-server-window',
        executionKind: 'unary' as const,
        supportedSources: ['server'] as const,
        supportedModes: ['sentence_window_commit'] as const,
        serverBillingKind: 'per_request' as const,
        textNormalization: {
          partialTextIsCumulative: true,
          finalTextIsCumulative: false,
        },
      },
      /** 中文：Provider 协议适配器只由公共执行器调用。 */
      adapter,
      /** 中文：新契约只允许工厂提供 Server 执行依赖。 */
      serverExecutionFactory,
    } as unknown as SttServiceDefinition;
    const registry: SttServiceResolver = {
      /** 中文：测试 Registry 按冻结 Provider/Service 返回唯一 Service。 */
      resolve: vi.fn(() => service),
    };
    resolveSttExecutionServiceMock.mockImplementation(
      (
        /** 中文：公共入口传入的冻结 STT 路由。 */
        requestRoute: { providerId: string; serviceId: string },
        /** 中文：公共入口使用的共享 Service Registry。 */
        requestRegistry: SttServiceResolver
      ) =>
        requestRegistry.resolve({
          providerId: requestRoute.providerId,
          serviceId: requestRoute.serviceId,
        })
    );

    const client = createSttBatchClient({
      /** 中文：Batch 客户端只消费设置层生成的冻结路由。 */
      executionRoute: route,
      /** 中文：测试注入共享 Registry，禁止客户端自行创建 Provider。 */
      registry,
      /** 中文：Server 控制面地址只验证配置快照被传递。 */
      reserveApiBaseUrl: 'http://control-plane.example',
      /** 中文：测试预留金额参数。 */
      reserveAmount: 1,
      /** 中文：测试预留有效期参数。 */
      reserveExpiresInSeconds: 300,
    });

    await expect(
      client.transcribe(audio, {
        /** 中文：测试请求使用稳定身份，供工厂和公共执行器关联。 */
        requestId: 'request-1',
        /** 中文：测试同一业务作用域内请求的并发隔离键。 */
        scopeKey: 'interview-session-1',
        /** 中文：测试请求所属的 STT 会话身份。 */
        sessionId: 'stt-session-1',
        /** 中文：测试显式传入的公共 STT 模式。 */
        mode: 'sentence_window_commit',
        /** 中文：测试显式传入的句窗提交阶段。 */
        operation: 'commit',
      })
    ).resolves.toEqual({ text: 'shared-server-result' });

    expect(serverExecutionFactory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          requestId: 'request-1',
          scopeKey: 'interview-session-1',
          sessionId: 'stt-session-1',
          mode: 'sentence_window_commit',
          operation: 'commit',
          route: expect.objectContaining({
            providerId: route.providerId,
            serviceId: route.serviceId,
            source: route.source,
          }),
          audio,
        }),
      })
    );
    expect(executeSttTranscriptionMock).toHaveBeenCalledTimes(1);
    expect(executeSttTranscriptionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'request-1',
        scopeKey: 'interview-session-1',
        sessionId: 'stt-session-1',
        route: expect.objectContaining({
          providerId: route.providerId,
          serviceId: route.serviceId,
        }),
        audio,
      }),
      expect.objectContaining({
        registry,
        createServerExecution: expect.any(Function),
      })
    );
    expect(adapter.transcribe).not.toHaveBeenCalled();
  });
});
