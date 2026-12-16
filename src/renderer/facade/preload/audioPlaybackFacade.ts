import type { ReplayAudioSegment } from 'renderer/application/domain/replay/audioBindings';
import { getAppAudioRecordingApi } from './calls/preloadInterviewFacade.calls';

export type ReplayAudioPlaybackSnapshot = {
  /** 当前被播放器控制的音频片段 ID。 */
  segmentId: string | null;
  /** 当前片段播放状态；idle 表示没有活动播放。 */
  status: 'idle' | 'playing' | 'paused';
  /** 当前片段播放进度，取值范围 0 到 1。 */
  progress: number;
};

let activeReplayAudio: HTMLAudioElement | null = null;
let activeReplayAudioUrl: string | null = null;
let activeReplaySegmentId: string | null = null;
let playbackSnapshot: ReplayAudioPlaybackSnapshot = {
  segmentId: null,
  status: 'idle',
  progress: 0,
};
const playbackListeners = new Set<
  (snapshot: ReplayAudioPlaybackSnapshot) => void
>();

const emitPlaybackSnapshot = (
  nextSnapshot: ReplayAudioPlaybackSnapshot
): void => {
  playbackSnapshot = nextSnapshot;
  for (const listener of playbackListeners) {
    listener(nextSnapshot);
  }
};

const clampProgress = (value: number): number =>
  Math.min(1, Math.max(0, value));

const resolveAudioProgress = (audio: HTMLAudioElement): number => {
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  if (duration <= 0) {
    return playbackSnapshot.progress;
  }
  return clampProgress(audio.currentTime / duration);
};

const cleanupActiveReplayAudioUrl = (): void => {
  if (activeReplayAudioUrl && typeof URL !== 'undefined') {
    URL.revokeObjectURL(activeReplayAudioUrl);
  }
  activeReplayAudioUrl = null;
};

export const subscribeReplayAudioPlayback = (
  listener: (snapshot: ReplayAudioPlaybackSnapshot) => void
): (() => void) => {
  playbackListeners.add(listener);
  return () => playbackListeners.delete(listener);
};

export const pauseReplayAudioBinding = (segmentId?: string): void => {
  if (!activeReplayAudio) {
    return;
  }
  if (segmentId && activeReplaySegmentId !== segmentId) {
    return;
  }
  activeReplayAudio.pause();
  emitPlaybackSnapshot({
    segmentId: activeReplaySegmentId,
    status: 'paused',
    progress: resolveAudioProgress(activeReplayAudio),
  });
};

export const deleteReplayAudioBindingFile = async (
  segment: ReplayAudioSegment
): Promise<void> => {
  const audioRecordingApi = getAppAudioRecordingApi();
  if (!audioRecordingApi?.deletePlaybackAudio) {
    throw new Error('audio playback file delete is unavailable');
  }
  await audioRecordingApi.deletePlaybackAudio({
    path: segment.storageRef.trim(),
  });
};

/**
 * Plays an audio segment already bound to a replay card.
 */
export const playReplayAudioBinding = async (
  segment: ReplayAudioSegment
): Promise<void> => {
  const audioPath = segment.storageRef.trim();
  if (!audioPath) {
    throw new Error('audio path is required');
  }
  if (
    activeReplayAudio &&
    activeReplaySegmentId === segment.segmentId &&
    playbackSnapshot.status === 'paused'
  ) {
    await activeReplayAudio.play();
    emitPlaybackSnapshot({
      segmentId: segment.segmentId,
      status: 'playing',
      progress: resolveAudioProgress(activeReplayAudio),
    });
    return;
  }
  if (
    typeof Audio === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    typeof URL.revokeObjectURL !== 'function'
  ) {
    throw new Error('audio playback is unavailable');
  }
  const audioRecordingApi = getAppAudioRecordingApi();
  if (!audioRecordingApi?.readPlaybackAudio) {
    throw new Error('audio playback file reader is unavailable');
  }
  const playbackAudio = await audioRecordingApi.readPlaybackAudio({
    path: audioPath,
  });
  const audioBlob = new Blob([playbackAudio.audio], {
    type: playbackAudio.mimeType,
  });
  const objectUrl = URL.createObjectURL(audioBlob);
  activeReplayAudio?.pause();
  cleanupActiveReplayAudioUrl();
  activeReplayAudioUrl = objectUrl;
  const playback = new Audio(objectUrl);
  activeReplayAudio = playback;
  activeReplaySegmentId = segment.segmentId;
  emitPlaybackSnapshot({
    segmentId: segment.segmentId,
    status: 'playing',
    progress: 0,
  });
  const emitProgress = () => {
    emitPlaybackSnapshot({
      segmentId: segment.segmentId,
      status: 'playing',
      progress: resolveAudioProgress(playback),
    });
  };
  const cleanup = () => {
    if (activeReplayAudio === playback) {
      activeReplayAudio = null;
      activeReplaySegmentId = null;
    }
    if (activeReplayAudioUrl === objectUrl) {
      cleanupActiveReplayAudioUrl();
    }
  };
  const completePlayback = () => {
    emitPlaybackSnapshot({
      segmentId: segment.segmentId,
      status: 'idle',
      progress: 1,
    });
    cleanup();
  };
  playback.addEventListener?.('timeupdate', emitProgress);
  playback.addEventListener?.('ended', completePlayback, { once: true });
  playback.addEventListener?.('error', cleanup, { once: true });
  playback.muted = false;
  playback.volume = 1;
  try {
    await playback.play();
  } catch (error) {
    cleanup();
    throw error;
  }
};
