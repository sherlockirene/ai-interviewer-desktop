import { describe, expect, it } from 'vitest';
import {
  resolveAudioSemanticRole,
  resolveRemoteCaptureDraftKind,
  resolveSafeInterviewMode,
} from '../interviewModeRouting';

describe('interviewModeRouting', () => {
  it('maps interviewee audio parties to question and candidate answer roles', () => {
    expect(resolveAudioSemanticRole('interviewee', 'remote')).toBe(
      'question_source'
    );
    expect(resolveAudioSemanticRole('interviewee', 'local')).toBe(
      'candidate_answer_source'
    );
  });

  it('maps interviewer audio parties to candidate answer and question roles', () => {
    expect(resolveAudioSemanticRole('interviewer', 'remote')).toBe(
      'candidate_answer_source'
    );
    expect(resolveAudioSemanticRole('interviewer', 'local')).toBe(
      'question_source'
    );
  });

  it('derives remote capture draft kind from mode', () => {
    expect(resolveRemoteCaptureDraftKind('interviewee')).toBe('question');
    expect(resolveRemoteCaptureDraftKind('interviewer')).toBe(
      'candidate_answer'
    );
  });

  it('falls back to interviewee for invalid mode values', () => {
    expect(resolveSafeInterviewMode('interviewer')).toBe('interviewer');
    expect(resolveSafeInterviewMode('')).toBe('interviewee');
    expect(resolveSafeInterviewMode('legacy')).toBe('interviewee');
    expect(resolveSafeInterviewMode(undefined)).toBe('interviewee');
  });
});
