// 本机隔离 Mock 控制面与真实 WAV 音频的端到端边界验收。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';
import { createControlPlaneClient } from 'preload/controlPlane/client/controlPlaneClient';
import { createDevMockSttServerSessionFactory } from 'preload/ai/request/stt/devMockSttServerSession';
import { createDevMockSttWebSocketStreamingAdapter } from 'preload/ai/request/stt/devMockSttWebSocketAdapter';
import type { DevMockSttWebSocket } from 'preload/ai/request/stt/devMockSttWebSocketProtocol';
import { createSttProviderRegistry } from 'preload/ai/request/stt/sttProviderRegistry';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';
import type { AudioChunk } from 'shared/audio/types';
import { createSttStreamingSessionRuntime } from '../streamingSessionRuntime';

const apiUrl = 'http://127.0.0.1:18787';

describe.skipIf(process.env.RUN_LOCAL_MOCK_ACCEPTANCE !== '1')('隔离本机 Server Mock 音频验收', () => {
  it('真实 WAV 的两段音频经授权 Mock 收尾，保持连接并在本地测试账本结算', async () => {
    const login = await fetch(`${apiUrl}/auth/login/password`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': 'local-mock-test' },
      body: JSON.stringify({ email: 'auto-question-mock@example.invalid', password: 'LocalMock12345' }),
    });
    expect(login.status).toBe(200);
    const auth = await login.json() as { user: { id: string }; sessionId: string; accessToken: string; refreshToken: string };
    const headers = { Authorization: `Bearer ${auth.accessToken}`, 'x-device-id': 'local-mock-test' };
    const providers = await (await fetch(`${apiUrl}/me/providers`, { headers })).json() as { providersByDomain: { stt: { providerConfigs: Record<string, { url: string; mock: boolean }> } } };
    expect(providers.providersByDomain.stt.providerConfigs['aliyun-stt-mock']).toMatchObject({ url: 'http://127.0.0.1:8788/mock/stt/v1', mock: true });
    const readBalance = async () => (await (await fetch(`${apiUrl}/me/profile`, { headers })).json() as { balance: number }).balance;
    const balanceBefore = await readBalance();
    const store = createAuthSessionStore();
    store.setAuthenticated({ userId: auth.user.id, sessionId: auth.sessionId, deviceId: 'local-mock-test', accessToken: auth.accessToken, refreshToken: auth.refreshToken, lastAuthAt: Date.now() });
    const controlPlaneClient = createControlPlaneClient({ authStore: store, refreshSessionOnce: async () => undefined });
    const registry = createSttProviderRegistry([{ providerId: 'aliyun-stt-mock', services: [{
      providerId: 'aliyun-stt-mock', serviceId: 'aliyun-streaming-mock', executionKind: 'streaming', supportedSources: ['server'], serverBillingKind: 'per_session_duration',
      capability: getSttServiceCapability('aliyun-stt-mock', 'aliyun-streaming-mock'),
      streamingAdapter: createDevMockSttWebSocketStreamingAdapter({ createWebSocket: url => {
        expect(new URL(url).origin).toBe('ws://127.0.0.1:8788');
        return new WebSocket(url) as unknown as DevMockSttWebSocket;
      } }),
      serverSessionFactory: createDevMockSttServerSessionFactory({ reserveApiBaseUrl: apiUrl, reserveAmount: 60, reserveExpiresInSeconds: 300, authStore: store, controlPlaneClient }),
    }] }]);
    const route = { domain: 'stt' as const, providerId: 'aliyun-stt-mock', serviceId: 'aliyun-streaming-mock', executionKind: 'streaming' as const, mode: 'continuous_stream' as const, audioSource: 'audio_device' as const, source: 'server' as const, model: 'paraformer-stream-mock', selectionKey: 'stt:aliyun-stt-mock:server:paraformer-stream-mock:aliyun-streaming-mock', fallbackReason: null };
    let onAudio: ((chunk: AudioChunk) => void) | undefined;
    const audioInput = { onData: (listener: (chunk: AudioChunk) => void) => { onAudio = listener; }, offData: () => { onAudio = undefined; }, start: async () => undefined, stop: async () => undefined, flushPendingAudio: async () => undefined };
    const runtime = createSttStreamingSessionRuntime({ audioInput, audioConfig: { mode: 'device' }, request: { requestId: 'local-mock-audio-acceptance', scopeKey: 'local-mock-audio', sessionId: 'local-mock-audio', mode: 'continuous_stream', route }, sessionContext: { route, scopeKey: 'local-mock-audio', sessionId: 'local-mock-audio', generation: 1 }, dependencies: { registry }, onEvent: () => undefined });
    const wav = readFileSync(resolve(process.cwd(), 'docs/manual-acceptance/automatic-question-turn/03-two-questions.wav'));
    const dataOffset = wav.indexOf(Buffer.from('data'));
    expect(dataOffset).toBeGreaterThan(0);
    const pcm = wav.subarray(dataOffset + 8, dataOffset + 8 + wav.readUInt32LE(dataOffset + 4));
    const emit = (start: number, end: number) => {
      const data = new Int16Array(end - start);
      for (let i = start; i < end; i += 1) data[i - start] = pcm.readInt16LE(i * 2);
      onAudio?.({ format: { sampleRate: 16000, channels: 1, bitDepth: 16 }, data, timestamp: Date.now(), source: 'device' });
    };
    const observed: Array<{ path: string; status: number; usage?: unknown; error?: unknown }> = [];
    const originalFetch = globalThis.fetch;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const response = await originalFetch(input, init);
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === `${apiUrl}/egress/report` || url === `${apiUrl}/usage/settle`) {
        const request = typeof init?.body === 'string' ? JSON.parse(init.body) as { usage?: unknown } : {};
        const result = await response.clone().json().catch(() => ({})) as { error?: { code?: string; details?: unknown } };
        observed.push({ path: new URL(url).pathname, status: response.status, usage: request.usage, error: result.error });
      }
      return response;
    });
    await runtime.start();
    try {
      expect(runtime.canFinalizeCurrentTurn()).toBe(true);
      emit(0, 150400);
      const first = await runtime.finalizeCurrentTurn();
      expect(first).toMatchObject({ text: '模拟第1段', boundary: { sessionId: 'local-mock-audio', segmentId: 1 } });
      emit(150400, pcm.length / 2);
      const second = await runtime.finalizeCurrentTurn();
      expect(second).toMatchObject({ text: '模拟第2段', boundary: { sessionId: 'local-mock-audio', segmentId: 2 } });
      expect(runtime.isActive()).toBe(true);
      await runtime.stop();
      await vi.waitFor(() => {
        expect(observed).toEqual(expect.arrayContaining([
          expect.objectContaining({ path: '/egress/report', status: 200 }),
          expect.objectContaining({ path: '/usage/settle', status: 200 }),
        ]));
      }, { timeout: 5000, interval: 100 });
      expect(await readBalance()).toBeLessThan(balanceBefore);
    } finally {
      if (runtime.isActive()) await runtime.cancel();
      fetchSpy.mockRestore();
    }
  }, 30000);
});
