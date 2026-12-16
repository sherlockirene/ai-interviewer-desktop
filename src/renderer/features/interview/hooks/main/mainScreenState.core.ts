// Core state helpers for MainScreen machine defaults.
import type { InterviewViewState } from
  'renderer/application/types/InterviewApplicationTypes';

export const createInitialInterviewViewState = (): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
});
