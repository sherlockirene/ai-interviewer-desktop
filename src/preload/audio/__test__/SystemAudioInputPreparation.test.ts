import { describe, expect, it, vi } from 'vitest';

const audioSourceMocks = vi.hoisted(() => ({
  /** 中文：模拟系统音频采集请求，验证它在 prepare 调用时立即发起。 */
  getSystemAudioStream: vi.fn(),
  /** 中文：设备来源在本测试中不应参与系统音频准备。 */
  getDeviceAudioStream: vi.fn(),
}));

vi.mock('../audioStreamSources', () => audioSourceMocks);

import { SystemAudioInput } from '../SystemAudioInput';

const createStream = () => {
  const track = { kind: 'audio', stop: vi.fn() };
  const stream = {
    getTracks: () => [track],
    getAudioTracks: () => [track],
    getVideoTracks: () => [],
  } as unknown as MediaStream;
  return { stream, track };
};

describe('SystemAudioInput preparation', () => {
  it('在 prepare 调用时立即发起系统音频采集请求', () => {
    const { stream } = createStream();
    audioSourceMocks.getSystemAudioStream.mockResolvedValue(stream);
    const input = new SystemAudioInput();

    const preparing = input.prepare({
      /** 中文：系统音频准备必须在用户点击启动的调用栈内触发。 */
      mode: 'system',
      audioSource: 'system_audio',
    });

    expect(audioSourceMocks.getSystemAudioStream).toHaveBeenCalledOnce();
    expect(preparing).toBeInstanceOf(Promise);
  });

  it('取消未完成的准备时拒绝等待方并释放迟到的音频流', async () => {
    const { stream, track } = createStream();
    let resolveStream: ((value: MediaStream) => void) | undefined;
    audioSourceMocks.getSystemAudioStream.mockReturnValue(
      new Promise<MediaStream>(resolve => {
        resolveStream = resolve;
      })
    );
    const input = new SystemAudioInput();

    const preparing = input.prepare({ mode: 'system' });
    await input.cancelPreparation();
    resolveStream?.(stream);

    await expect(preparing).rejects.toMatchObject({ name: 'AbortError' });
    expect(track.stop).toHaveBeenCalledOnce();
  });
});
