import { describe, expect, it } from 'vitest';

import type { SttExecutionRequest } from '../../../ai/request/stt/sttExecutionTypes';
import { createTencentServerSessionFactory } from '../lifecycle';

/** 中文：构造腾讯实时 Server 会话工厂需要的冻结请求。 */
const createRequest = (): SttExecutionRequest => ({
  requestId: 'tencent-session-request-1',
  sessionId: 'tencent-session-1',
  mode: 'continuous_stream',
  operation: 'partial',
  route: {
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId: 'tencent-realtime',
    executionKind: 'streaming',
    audioSource: 'audio_device',
    source: 'server',
    mode: 'continuous_stream',
    model: '16k_zh',
    selectionKey: 'stt:tencent-asr:server:16k_zh:tencent-realtime',
    fallbackReason: null,
  },
  audio: {
    audio: new Uint8Array(),
    format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
    mimeType: 'audio/wav',
    source: 'device',
  },
});

describe('Tencent realtime STT Server lifecycle factory', () => {
  it('固定使用 long_session/second，并返回公共计费控制面', () => {
    const factory = createTencentServerSessionFactory({
      /** 中文：测试控制面地址；不发起真实网络请求。 */
      reserveApiBaseUrl: 'http://localhost:8787',
      /** 中文：测试会话的保底预留金额。 */
      reserveAmount: 60,
      /** 中文：测试控制面租约有效期，单位为秒。 */
      reserveExpiresInSeconds: 300,
    });

    const execution = factory.create({
      /** 中文：工厂必须接收冻结的长连接请求。 */
      request: createRequest(),
    });

    expect(execution.descriptor).toMatchObject({
      domain: 'stt',
      providerType: 'STT',
      providerId: 'real-tencent-asr',
      operation: 'long_session',
      mode: 'server',
      isServerManaged: true,
      reserve: {
        usageUnit: 'second',
        usageQuantity: 1,
      },
    });
    expect(execution.controlPlane).toBeDefined();
  });
});
