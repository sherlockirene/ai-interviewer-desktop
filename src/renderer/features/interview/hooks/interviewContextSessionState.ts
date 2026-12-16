// Session-scoped state helpers for interview context projection and drafts.

import type {
  JobDescriptionExtractionResult,
  ResumeExtractionResult,
} from 'lib/ai/extraction';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import type {
  InterviewContext,
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';

import {
  buildJobContextPromptFromInfo,
  buildResumeContextPromptFromInfo,
} from './structuredInfoSchemaHelpers';

export type ExtractionStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error'
  | 'partial'
  | 'persistence_failed';

export type SessionProjection = {
  resume: ResumeInfo | null;
  jobDescription: JobDescriptionInfo | null;
  compactSummary: string;
  draftResumeText: string;
  draftJobText: string;
  resumeStatus: ExtractionStatus;
  jobStatus: ExtractionStatus;
  currentExtractionSessionId: string | null;
};

export type SessionUiState = {
  draftResumeText: string | null;
  draftJobText: string | null;
  /** Independent editing states - both can be true simultaneously */
  isResumeRawEditing: boolean;
  isJobRawEditing: boolean;
  isResumeStructuredEditing: boolean;
  isJobStructuredEditing: boolean;
  resumeStatus: ExtractionStatus;
  jobStatus: ExtractionStatus;
  resumePreview: ResumeInfo | null;
  jobPreview: JobDescriptionInfo | null;
  activeResumeRequestId: number | null;
  activeJobRequestId: number | null;
  /** 中文：最近一次简历请求编号；终态页面仍用它订阅公共快照。 */
  lastResumeRequestId: number | null;
  /** 中文：最近一次岗位请求编号；终态页面仍用它订阅公共快照。 */
  lastJobRequestId: number | null;
  activeResumeTelemetryGroupId: string | null;
  activeJobTelemetryGroupId: string | null;
  lastResumeTelemetryGroupId: string | null;
  lastJobTelemetryGroupId: string | null;
  resumePerformance: AiPerformanceMetrics | null;
  jobPerformance: AiPerformanceMetrics | null;
  /** Model name used for the last successful resume extraction */
  resumeExtractionModel: string | null;
  /** Model name used for the last successful job extraction */
  jobExtractionModel: string | null;
};

/**
 * Creates the transient UI state used for one interview session.
 */
export const createSessionUiState = (): SessionUiState => ({
  draftResumeText: null,
  draftJobText: null,
  isResumeRawEditing: false,
  isJobRawEditing: false,
  isResumeStructuredEditing: false,
  isJobStructuredEditing: false,
  resumeStatus: 'idle',
  jobStatus: 'idle',
  resumePreview: null,
  jobPreview: null,
  activeResumeRequestId: null,
  activeJobRequestId: null,
  lastResumeRequestId: null,
  lastJobRequestId: null,
  activeResumeTelemetryGroupId: null,
  activeJobTelemetryGroupId: null,
  lastResumeTelemetryGroupId: null,
  lastJobTelemetryGroupId: null,
  resumePerformance: null,
  jobPerformance: null,
  resumeExtractionModel: null,
  jobExtractionModel: null,
});

/**
 * Creates the empty projection mirrored into the legacy interview context store.
 */
export const createEmptyProjection = (): SessionProjection => ({
  resume: null,
  jobDescription: null,
  compactSummary: '',
  draftResumeText: '',
  draftJobText: '',
  resumeStatus: 'idle',
  jobStatus: 'idle',
  currentExtractionSessionId: null,
});

/**
 * Normalizes extraction results into persisted resume info.
 */
export const normalizeResumeInfo = (
  rawText: string,
  result: ResumeExtractionResult
): ResumeInfo => ({
  rawText,
  extractedInfo: result.extractedInfo,
  generatedTitle: result.generatedTitle,
  compactSummary: result.compactSummary,
  extractionQuality: result.quality,
  contextPrompt: buildResumeContextPromptFromInfo(result.extractedInfo),
  reasoning: result.reasoning,
});

/**
 * Normalizes extraction results into persisted job info.
 */
export const normalizeJobDescriptionInfo = (
  rawText: string,
  result: JobDescriptionExtractionResult
): JobDescriptionInfo => ({
  rawText,
  extractedInfo: result.extractedInfo,
  generatedTitle: result.generatedTitle,
  compactSummary: result.compactSummary,
  extractionQuality: result.quality,
  contextPrompt: buildJobContextPromptFromInfo(result.extractedInfo),
  reasoning: result.reasoning,
});

/**
 * Derives the selected-session projection consumed by the detail view and store.
 */
export const createSessionProjection = (input: {
  sessionId: string;
  context: InterviewContext;
  uiState: SessionUiState;
}): SessionProjection => {
  const { sessionId, context, uiState } = input;
  const resume = uiState.resumePreview ?? context.resume ?? null;
  const jobDescription = uiState.jobPreview ?? context.jobDescription ?? null;

  return {
    resume,
    jobDescription,
    compactSummary: '',
    draftResumeText: uiState.draftResumeText ?? context.resume?.rawText ?? '',
    draftJobText: uiState.draftJobText ?? context.jobDescription?.rawText ?? '',
    resumeStatus:
      uiState.resumeStatus === 'idle' && context.resume?.extractedInfo
        ? 'success'
        : uiState.resumeStatus,
    jobStatus:
      uiState.jobStatus === 'idle' && context.jobDescription?.extractedInfo
        ? 'success'
        : uiState.jobStatus,
    currentExtractionSessionId:
      uiState.activeResumeRequestId !== null ||
      uiState.activeJobRequestId !== null
        ? sessionId
        : null,
  };
};
