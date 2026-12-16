// Text configuration for Interview Context Panel components.
// Centralizes all user-facing strings for i18n support and consistency.

import { INTERVIEW_CONTEXT_TEXT } from '../../text/interviewText';
import { TEXT as INTERVIEW_REPLAY_DETAIL_TEXT } from '../interviewReplayDetailText';

export interface InterviewContextPanelText {
  /** Label for title input */
  titleLabel: string;
  /** Placeholder for title input */
  titlePlaceholder: string;
  unnamedInterview: string;
  /** Label for export button */
  exportLabel: string;
  /** Label for end interview button */
  endInterviewLabel: string;
  /** Panel title */
  panelTitle: string;
  /** Prefix for resume status badge */
  resumePrefix: string;
  /** Prefix for job status badge */
  jobPrefix: string;
  /** State label strings */
  stateLabels: {
    extracted: string;
    notExtracted: string;
    extractFailed: string;
  };
}

/** Build text after the app language has initialized; avoid freezing import-time translations. */
export const getDefaultInterviewContextPanelText =
  (): InterviewContextPanelText => ({
    titleLabel: INTERVIEW_CONTEXT_TEXT.input.titleLabel,
    titlePlaceholder: INTERVIEW_CONTEXT_TEXT.input.titlePlaceholder,
    unnamedInterview: INTERVIEW_CONTEXT_TEXT.unnamedInterview,
    exportLabel: INTERVIEW_REPLAY_DETAIL_TEXT.header.export,
    endInterviewLabel: INTERVIEW_REPLAY_DETAIL_TEXT.header.end,
    panelTitle: INTERVIEW_CONTEXT_TEXT.title,
    resumePrefix: INTERVIEW_CONTEXT_TEXT.status.resume,
    jobPrefix: INTERVIEW_CONTEXT_TEXT.status.job,
    stateLabels: {
      extracted: INTERVIEW_CONTEXT_TEXT.status.extracted,
      notExtracted: INTERVIEW_CONTEXT_TEXT.status.notExtracted,
      extractFailed: INTERVIEW_CONTEXT_TEXT.status.extractFailed,
    },
  });
