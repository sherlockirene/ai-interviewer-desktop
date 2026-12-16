/** 中文：worker 只加载随包模型，异常响应不携带厂商错误原文。 */
import { describe, expect, it, vi } from 'vitest';
const load = () => import('../ttsUtilityHost').catch(() => null);

describe('TTS utility host', () => {
  it('loads resources only after validating text and returns the shared audio shape', async () => {
    const module = await load();
    let receive: ((event: { data: object }) => void) | undefined;
    const postMessage = vi.fn();
    const audio = { bytes: new ArrayBuffer(44), mimeType: 'audio/wav' };
    const createRuntime = vi.fn(() => ({ synthesize: vi.fn(() => audio) }));
    module?.attachLocalTtsUtilityHost(
      {
        on: (_event: string, callback: typeof receive) => {
          receive = callback;
        },
        postMessage,
      } as never,
      createRuntime as never
    );
    expect(receive).toBeDefined();
    receive!({
      data: {
        requestKey: 'bad',
        intent: { text: ' ' },
        voiceId: '3',
        resourcesRoot: '/app/resources',
      },
    });
    await vi.waitFor(() =>
      expect(postMessage).toHaveBeenCalledWith({
        requestKey: 'bad',
        ok: false,
        reason: 'tts_text_required',
      })
    );
    expect(createRuntime).not.toHaveBeenCalled();
    receive!({
      data: {
        requestKey: 'valid',
        intent: { text: '题干' },
        voiceId: '3',
        resourcesRoot: '/app/resources',
      },
    });
    await vi.waitFor(() =>
      expect(postMessage).toHaveBeenCalledWith({
        requestKey: 'valid',
        ok: true,
        audio,
      })
    );
    expect(createRuntime).toHaveBeenCalledWith('/app/resources');
  });
  it('does not return native error text or question content to the main bridge', async () => {
    const module = await load();
    let receive: ((event: { data: object }) => void) | undefined;
    const postMessage = vi.fn();
    module?.attachLocalTtsUtilityHost(
      {
        on: (_event: string, callback: typeof receive) => {
          receive = callback;
        },
        postMessage,
      } as never,
      (() => {
        throw new Error('native raw text or private details');
      }) as never
    );
    expect(receive).toBeDefined();
    receive!({
      data: {
        requestKey: 'failed',
        intent: { text: '题干' },
        voiceId: '3',
        resourcesRoot: '/app/resources',
      },
    });
    await vi.waitFor(() =>
      expect(postMessage).toHaveBeenCalledWith({
        requestKey: 'failed',
        ok: false,
        reason: 'tts_local_failed',
      })
    );
  });
});
