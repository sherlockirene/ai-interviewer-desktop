// 复用浏览器 Audio/Blob 机制，完整字节在内存交付，不创建临时文件。
import type {
  AudioPlaybackEvent,
  AudioPlaybackPort,
} from '../domain/AudioPlaybackPort';

/** 创建独立字节播放器；释放监听器和 URL 后，迟到事件不再外发。 */
export const createByteAudioPlayback = (): AudioPlaybackPort => {
  let release: (() => void) | undefined;
  const stop = () => release?.();
  return {
    stop,
    async play(audio, onEvent) {
      stop();
      if (
        typeof Audio === 'undefined' ||
        typeof URL?.createObjectURL !== 'function'
      ) {
        throw new Error('audio_playback_unavailable');
      }
      const url = URL.createObjectURL(
        new Blob([audio.bytes], {
          type: audio.mimeType,
        })
      );
      let element: HTMLAudioElement;
      try {
        element = new Audio(url);
      } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
      }
      let active = true;
      const cleanup = () => {
        if (!active) return;
        active = false;
        element.removeEventListener('ended', ended);
        element.removeEventListener('error', failed);
        element.pause();
        element.removeAttribute('src');
        element.load();
        URL.revokeObjectURL(url);
        if (release === cleanup) release = undefined;
      };
      const finish = (event: AudioPlaybackEvent) => {
        if (!active) return;
        cleanup();
        onEvent(event);
      };
      const ended = () => finish('ended');
      const failed = () => finish('error');
      release = cleanup;
      element.addEventListener('ended', ended);
      element.addEventListener('error', failed);
      try {
        await element.play();
      } catch (error) {
        cleanup();
        throw error;
      }
    },
  };
};
