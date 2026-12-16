// Audio preview playback helper for STT cloud snapshot.
import type { AppError } from 'shared/appError';
import type { SttAudioInput } from 'shared/stt/types';

export const playSnapshotAudio = async (
  snapshot: SttAudioInput,
  startSeconds: number
): Promise<{
  audio: HTMLAudioElement;
  cleanup: () => void;
}> => {
  if (
    typeof Audio === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    typeof URL.revokeObjectURL !== 'function'
  ) {
    const error: AppError = {
      code: 'provider_not_configured',
      reason: 'preview_unavailable',
    };
    throw error;
  }
  const audioBytes = Uint8Array.from(snapshot.audio);
  const audioBlob = new Blob([audioBytes], {
    type: snapshot.mimeType ?? 'audio/wav',
  });
  const objectUrl = URL.createObjectURL(audioBlob);
  const audio = new Audio(objectUrl);
  const normalizedStartSeconds =
    Number.isFinite(startSeconds) && startSeconds > 0 ? startSeconds : 0;
  const cleanup = () => {
    URL.revokeObjectURL(objectUrl);
  };
  audio.addEventListener('ended', cleanup, { once: true });
  audio.addEventListener('error', cleanup, { once: true });
  try {
    if (normalizedStartSeconds > 0) {
      const setStartPosition = () => {
        try {
          audio.currentTime = normalizedStartSeconds;
        } catch {
          // Keep default currentTime when browser rejects seeking at startup.
        }
      };
      if (audio.readyState >= 1) {
        setStartPosition();
      } else {
        audio.addEventListener('loadedmetadata', setStartPosition, {
          once: true,
        });
      }
    }
    audio.muted = false;
    audio.volume = 1;
    await audio.play();
  } catch (error) {
    cleanup();
    throw error;
  }
  return { audio, cleanup };
};
