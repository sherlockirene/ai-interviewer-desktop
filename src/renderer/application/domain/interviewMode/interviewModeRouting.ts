// Pure routing helpers for interview mode and audio semantics.

import type {
  AudioParty,
  AudioSemanticRole,
  CaptureDraftKind,
  InterviewMode,
} from './interviewModeTypes';

export const resolveSafeInterviewMode = (value: unknown): InterviewMode => {
  return value === 'interviewer' ? 'interviewer' : 'interviewee';
};

export const resolveAudioSemanticRole = (
  mode: InterviewMode,
  party: AudioParty
): AudioSemanticRole => {
  if (mode === 'interviewer') {
    return party === 'remote' ? 'candidate_answer_source' : 'question_source';
  }
  return party === 'remote' ? 'question_source' : 'candidate_answer_source';
};

export const resolveRemoteCaptureDraftKind = (
  mode: InterviewMode
): CaptureDraftKind => {
  return mode === 'interviewer' ? 'candidate_answer' : 'question';
};
