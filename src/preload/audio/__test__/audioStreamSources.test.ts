import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getScreenCaptureStream,
  getSystemAudioStream,
} from '../audioStreamSources';

vi.mock('electron', () => ({
}));

const createTrack = (
  kind: 'audio' | 'video',
  readyState: 'live' | 'ended' = 'live'
) => ({
  /** 中文：测试轨道类型，验证系统音频来源没有误用视频轨道。 */
  kind,
  /** 中文：默认模拟可用的实时轨道，避免测试绕过真实 readyState 校验。 */
  readyState,
  /** 中文：测试轨道停止函数，验证失败和成功路径都释放视频轨道。 */
  stop: vi.fn(),
});

const createMediaStream = (input: {
  /** 中文：测试系统音频轨道；为空时模拟桌面捕获没有可用音频。 */
  audioTracks?: ReturnType<typeof createTrack>[];
  /** 中文：测试桌面捕获返回的视频轨道。 */
  videoTracks?: ReturnType<typeof createTrack>[];
}) => {
  const audioTracks = input.audioTracks ?? [];
  const videoTracks = input.videoTracks ?? [];
  return {
    /** 中文：按浏览器 MediaStream 约定返回音频轨道。 */
    getAudioTracks: () => audioTracks,
    /** 中文：按浏览器 MediaStream 约定返回视频轨道。 */
    getVideoTracks: () => videoTracks,
    /** 中文：按浏览器 MediaStream 约定返回全部轨道。 */
    getTracks: () => [...audioTracks, ...videoTracks],
  } as unknown as MediaStream;
};

describe('audioStreamSources', () => {
  const getUserMedia = vi.fn();
  const getDisplayMedia = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    getUserMedia.mockReset();
    getDisplayMedia.mockReset();
    getDisplayMedia.mockResolvedValue(undefined);
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        mediaDevices: {
          /** 中文：模拟 Electron 桌面音频捕获入口。 */
          getUserMedia,
          /** 中文：模拟浏览器系统音频回退入口。 */
          getDisplayMedia,
        },
      },
    });
  });

  it('系统音频通过显示媒体公共采集路径，并释放视频轨道', async () => {
    const audioTrack = createTrack('audio');
    const videoTrack = createTrack('video');
    const stream = createMediaStream({
      audioTracks: [audioTrack],
      videoTracks: [videoTrack],
    });
    getDisplayMedia.mockResolvedValue(stream);

    await expect(getSystemAudioStream()).resolves.toBe(stream);

    expect(getDisplayMedia).toHaveBeenCalledWith({ audio: true, video: true });
    expect(videoTrack.stop).toHaveBeenCalledOnce();
  });

  it('屏幕能力探针通过同一显示媒体入口取得实时视频轨道', async () => {
    const videoTrack = createTrack('video');
    const stream = createMediaStream({ videoTracks: [videoTrack] });
    getDisplayMedia.mockResolvedValue(stream);

    await expect(getScreenCaptureStream()).resolves.toBe(stream);

    expect(getDisplayMedia).toHaveBeenCalledWith({
      audio: false,
      video: true,
    });
    expect(videoTrack.stop).not.toHaveBeenCalled();
  });

  it('系统音频采集不依赖预加载进程中的 Electron desktopCapturer 对象', async () => {
    const audioTrack = createTrack('audio');
    const videoTrack = createTrack('video');
    const stream = createMediaStream({
      audioTracks: [audioTrack],
      videoTracks: [videoTrack],
    });
    getDisplayMedia.mockResolvedValue(stream);

    await expect(getSystemAudioStream()).resolves.toBe(stream);

    expect(getDisplayMedia).toHaveBeenCalledOnce();
    expect(videoTrack.stop).toHaveBeenCalledOnce();
  });

  it('捕获结果没有音频轨道时明确失败，并释放全部已打开的轨道', async () => {
    const videoTrack = createTrack('video');
    const stream = createMediaStream({ videoTracks: [videoTrack] });
    getDisplayMedia.mockResolvedValue(stream);

    await expect(getSystemAudioStream()).rejects.toThrow(
      'System audio capture returned no live audio track'
    );

    expect(videoTrack.stop).toHaveBeenCalledOnce();
  });

  it('捕获结果只有已结束音频轨道时明确失败，并释放全部已打开的轨道', async () => {
    /** 中文：模拟系统权限失效时 Electron 返回的 dead audio track。 */
    const audioTrack = createTrack('audio', 'ended');
    const videoTrack = createTrack('video');
    const stream = createMediaStream({
      audioTracks: [audioTrack],
      videoTracks: [videoTrack],
    });
    getDisplayMedia.mockResolvedValue(stream);

    await expect(getSystemAudioStream()).rejects.toThrow(
      'System audio capture returned no live audio track'
    );

    expect(audioTrack.stop).toHaveBeenCalledOnce();
    expect(videoTrack.stop).toHaveBeenCalledOnce();
  });
});
