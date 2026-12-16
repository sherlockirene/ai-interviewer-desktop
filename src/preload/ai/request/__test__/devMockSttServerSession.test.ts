import { describe, expect, it } from 'vitest';

import { createDevMockSttServerSessionFactory } from '../stt/devMockSttServerSession';

describe('development mock STT server session factory', () => {
  it('为 mock streaming Service 创建公共 Server 计费描述和控制面', () => {
    const factory = createDevMockSttServerSessionFactory({
      /** 中文：mock Server 控制面地址。 */
      reserveApiBaseUrl: 'http://localhost:8787',
      /** 中文：测试使用的保底预留点数。 */
      reserveAmount: 60,
      /** 中文：测试会话的预留有效期，单位为秒。 */
      reserveExpiresInSeconds: 300,
    });
    const execution = factory.create({
      request: {
        requestId: 'stt-mock-session-1',
        mode: 'continuous_stream',
        operation: 'partial',
        route: {
          domain: 'stt',
          providerId: 'aliyun-stt-mock',
          serviceId: 'aliyun-streaming-mock',
          executionKind: 'streaming',
          source: 'server',
          mode: 'continuous_stream',
          /** 中文：Mock Server 会话使用设备音频来源。 */
          audioSource: 'audio_device',
          model: 'paraformer-stream-mock',
          selectionKey: 'stt:aliyun-stt-mock:server:paraformer-stream-mock:aliyun-streaming-mock',
          fallbackReason: null,
        },
        audio: {
          audio: new Uint8Array([0]),
          format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
          mimeType: 'audio/wav',
          source: 'device',
        },
      },
    });

    expect(execution.descriptor).toMatchObject({
      domain: 'stt',
      providerType: 'STT',
      providerId: 'aliyun-stt-mock',
      operation: 'recognize_session',
      mode: 'server',
      isServerManaged: true,
      reserve: {
        usageUnit: 'second',
        usageQuantity: 1,
        idempotencyKeyPrefix: 'stt-mock-session',
      },
    });
    expect(execution.controlPlane).toBeDefined();
  });
});
