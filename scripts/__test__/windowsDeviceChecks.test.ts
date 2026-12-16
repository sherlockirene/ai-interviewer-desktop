// 设备验收只报告状态；成功、失败及超时都必须释放采集轨道。
import { describe, expect, it, vi } from 'vitest';

const loadProbe = async () => {
  const module = await import('../windowsDeviceChecks').catch(() => null);
  expect(module?.probeMediaStream).toBeTypeOf('function');
  if (!module) throw new Error('device_probe_missing');
  return module.probeMediaStream;
};

describe('Windows device smoke probe', () => {
  it('checks live tracks and releases all tracks without returning media', async () => {
    const probe = await loadProbe();
    const track = { kind: 'audio', readyState: 'live', stop: vi.fn() };
    const result = await probe(async () => ({ getTracks: () => [track] }) as unknown as MediaStream, 'audio');
    expect(result).toEqual({ ok: true, trackCount: 1 });
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it('rejects streams with no requested live track and still releases them', async () => {
    const probe = await loadProbe();
    const track = { kind: 'video', readyState: 'live', stop: vi.fn() };
    expect(await probe(async () => ({ getTracks: () => [track] }) as unknown as MediaStream, 'audio')).toEqual({ ok: false, errorCode: 'no_live_audio_track' });
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it('reports stable errors without returning device names or raw exceptions', async () => {
    const probe = await loadProbe();
    expect(await probe(async () => { throw new DOMException('private device detail', 'NotAllowedError'); }, 'audio')).toEqual({ ok: false, errorCode: 'NotAllowedError' });
  });

  it('releases a stream arriving after the timeout', async () => {
    const probe = await loadProbe();
    let resolveStream!: (stream: MediaStream) => void;
    const pending = new Promise<MediaStream>(resolve => { resolveStream = resolve; });
    const result = await probe(() => pending, 'audio', 5);
    expect(result).toEqual({ ok: false, errorCode: 'probe_timeout' });
    const stop = vi.fn();
    resolveStream({ getTracks: () => [{ stop }] } as unknown as MediaStream);
    await vi.waitFor(() => expect(stop).toHaveBeenCalledOnce());
  });
});
