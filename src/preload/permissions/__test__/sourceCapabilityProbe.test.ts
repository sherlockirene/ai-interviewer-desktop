import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_SOURCE_CAPABILITY_PROBE_TIMEOUT_MS,
  createSourceCapabilityProbe,
} from '../sourceCapabilityProbe';

const createAudioStream = () => {
  const audioTrack = { stop: vi.fn() };
  return {
    getAudioTracks: () => [audioTrack],
    getTracks: () => [audioTrack],
  } as unknown as MediaStream;
};

describe('createSourceCapabilityProbe', () => {
  it('默认探针时限足够覆盖 macOS 首次显示媒体初始化', () => {
    expect(DEFAULT_SOURCE_CAPABILITY_PROBE_TIMEOUT_MS).toBe(5000);
  });

  it('默认屏幕探针通过真实显示媒体流验证，而不是仅凭来源枚举报告可用', async () => {
    const videoTrack = { readyState: 'live', stop: vi.fn() };
    const getDisplayMedia = vi.fn().mockResolvedValue({
      getVideoTracks: () => [videoTrack],
      getTracks: () => [videoTrack],
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getDisplayMedia } },
    });
    const probe = createSourceCapabilityProbe();

    await expect(
      probe.probe({
        /** 中文：本次验证针对系统屏幕捕获能力。 */
        source: 'screen_capture',
      })
    ).resolves.toMatchObject({
      source: 'screen_capture',
      ok: true,
      evidence: 'active_probe',
      errorCode: 'none',
    });
    expect(getDisplayMedia).toHaveBeenCalledWith({ audio: false, video: true });
    expect(videoTrack.stop).toHaveBeenCalledTimes(1);
  });

  it('屏幕流没有实时视频轨道时返回不可用并释放已打开的轨道', async () => {
    const videoTrack = { readyState: 'ended', stop: vi.fn() };
    const getDisplayMedia = vi.fn().mockResolvedValue({
      getVideoTracks: () => [videoTrack],
      getTracks: () => [videoTrack],
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { mediaDevices: { getDisplayMedia } },
    });
    const probe = createSourceCapabilityProbe();

    await expect(
      probe.probe({ source: 'screen_capture' })
    ).resolves.toMatchObject({
      source: 'screen_capture',
      ok: false,
      errorCode: 'probe_failed',
    });
    expect(videoTrack.stop).toHaveBeenCalledTimes(1);
  });

  it('成功验证系统音频来源后释放临时音频轨道', async () => {
    const stream = createAudioStream();
    const probe = createSourceCapabilityProbe({
      /** 中文：测试注入已有系统音频采集管道。 */
      openSystemAudio: vi.fn().mockResolvedValue(stream),
    });

    await expect(
      probe.probe({
        /** 中文：本次验证针对主页面选择的系统音频来源。 */
        source: 'system_audio',
      })
    ).resolves.toMatchObject({
      source: 'system_audio',
      ok: true,
      evidence: 'active_probe',
      errorCode: 'none',
    });
    expect(stream.getTracks()[0].stop).toHaveBeenCalledTimes(1);
  });

  it('系统音频没有可用轨道时返回不可用而不报告成功', async () => {
    const track = { stop: vi.fn() };
    const stream = {
      getAudioTracks: () => [],
      getTracks: () => [track],
    } as unknown as MediaStream;
    const probe = createSourceCapabilityProbe({
      /** 中文：测试注入没有音频轨道的错误采集结果。 */
      openSystemAudio: vi.fn().mockResolvedValue(stream),
    });

    await expect(
      probe.probe({
        /** 中文：本次验证针对系统音频来源。 */
        source: 'system_audio',
      })
    ).resolves.toMatchObject({
      source: 'system_audio',
      ok: false,
      errorCode: 'no_audio_track',
    });
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('探针超时后返回可识别错误，并清理迟到的音频流', async () => {
    let resolveStream: ((stream: MediaStream) => void) | undefined;
    const streamPromise = new Promise<MediaStream>(resolve => {
      resolveStream = resolve;
    });
    const probe = createSourceCapabilityProbe({
      /** 中文：测试模拟底层采集迟迟不返回。 */
      openSystemAudio: vi.fn().mockReturnValue(streamPromise),
      /** 中文：缩短测试超时，不改变生产默认时限。 */
      timeoutMs: 5,
    });

    await expect(
      probe.probe({
        /** 中文：本次验证针对系统音频来源。 */
        source: 'system_audio',
      })
    ).resolves.toMatchObject({
      source: 'system_audio',
      ok: false,
      errorCode: 'probe_timeout',
    });

    const stream = createAudioStream();
    resolveStream?.(stream);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(stream.getTracks()[0].stop).toHaveBeenCalledTimes(1);
  });
});
