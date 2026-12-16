// 字节播放器的资源回收与迟到事件回归，不访问真实音频设备。
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createByteAudioPlayback } from '../byteAudioPlayback';

class FakeAudio extends EventTarget {
  static instances: FakeAudio[] = [];
  play = vi.fn(async () => undefined);
  pause = vi.fn();
  removeAttribute = vi.fn();
  load = vi.fn();
  constructor(public src: string) {
    super();
    FakeAudio.instances.push(this);
  }
}
const setup = async () => {
  FakeAudio.instances = [];
  vi.stubGlobal('Audio', FakeAudio);
  const revoke = vi.fn();
  vi.stubGlobal('URL', {
    createObjectURL: vi.fn(() => `blob:${FakeAudio.instances.length}`),
    revokeObjectURL: revoke,
  });
  return { player: createByteAudioPlayback(), revoke };
};
const audio = { bytes: new ArrayBuffer(44), mimeType: 'audio/wav' as const };
afterEach(() => vi.unstubAllGlobals());

describe('byte audio playback', () => {
  it('结束时释放 URL 并只交付一次终态', async () => {
    const { player, revoke } = await setup();
    const onEvent = vi.fn();
    await player.play(audio, onEvent);
    const element = FakeAudio.instances[0];
    element.dispatchEvent(new Event('ended'));
    element.dispatchEvent(new Event('error'));
    player.stop();
    expect(onEvent.mock.calls).toEqual([['ended']]);
    expect(revoke).toHaveBeenCalledOnce();
    expect(element.pause).toHaveBeenCalledOnce();
  });

  it('替换后忽略旧音频事件，停止不伪造结束', async () => {
    const { player, revoke } = await setup();
    const old = vi.fn();
    const current = vi.fn();
    await player.play(audio, old);
    await player.play(audio, current);
    FakeAudio.instances[0].dispatchEvent(new Event('ended'));
    expect(old).not.toHaveBeenCalled();
    expect(current).not.toHaveBeenCalled();
    player.stop();
    FakeAudio.instances[1].dispatchEvent(new Event('ended'));
    expect(current).not.toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledTimes(2);
  });

  it('play 拒绝释放资源，允许下一次重播', async () => {
    const { player, revoke } = await setup();
    const original = FakeAudio;
    vi.stubGlobal('Audio', class extends original {
      play = vi.fn(async () => { throw new Error('blocked'); });
    });
    await expect(player.play(audio, vi.fn())).rejects.toThrow('blocked');
    expect(revoke).toHaveBeenCalledOnce();
    vi.stubGlobal('Audio', original);
    await player.play(audio, vi.fn());
    player.stop();
    expect(revoke).toHaveBeenCalledTimes(2);
  });
});
