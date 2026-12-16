// Session mode schema helpers for behavior section view decisions.
import type { SttSessionMode } from 'shared/stt/types';

export const DEFAULT_STT_SESSION_MODE: SttSessionMode = 'continuous_stream';

export const isContinuousStreamMode = (
  mode: SttSessionMode
): boolean => mode === 'continuous_stream';

export const isSentenceWindowCommitMode = (
  mode: SttSessionMode
): boolean => mode === 'sentence_window_commit';
