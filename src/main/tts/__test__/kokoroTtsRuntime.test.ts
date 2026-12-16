/** 中文：本地模型端口通过注入测试，正常测试不加载真实模型。 */
import { describe, expect, it, vi } from 'vitest';
const load = () => import('../kokoroTtsRuntime').catch(() => null);

describe('Kokoro runtime', () => {
  it('translates the generic intent and emits bounded PCM WAV without filesystem IO', async () => {
    const module = await load();
    const generate = vi.fn(() => ({
      samples: new Float32Array([-1, 0, 1]),
      sampleRate: 24000,
    }));
    const runtime = module?.createKokoroTtsRuntime({ generate });
    const result = runtime?.synthesize({ text: '你好', language: 'zh' }, '3');
    expect(generate).toHaveBeenCalledWith({
      text: '你好',
      sid: 3,
      speed: 1,
      enableExternalBuffer: false,
    });
    expect(result?.mimeType).toBe('audio/wav');
    expect(result?.sampleRate).toBe(24000);
    expect(result?.bytes.byteLength).toBe(50);
    expect(new DataView(result!.bytes).getInt16(44, true)).toBe(-32768);
    expect(new DataView(result!.bytes).getInt16(48, true)).toBe(32767);
  });
  it('rejects invalid input and voice before running the model, and invalid model audio', async () => {
    const module = await load();
    const generate = vi.fn(() => ({
      samples: new Float32Array([NaN]),
      sampleRate: 24000,
    }));
    const runtime = module?.createKokoroTtsRuntime({ generate });
    for (const [text, voice] of [
      [' ', '3'],
      ['你好', '../voice'],
      ['你好', '103'],
      ['好'.repeat(601), '3'],
    ]) {
      expect(() => runtime?.synthesize({ text }, voice)).toThrow();
    }
    expect(generate).not.toHaveBeenCalled();
    expect(() => runtime?.synthesize({ text: '你好' }, '3')).toThrow();
  });
});
