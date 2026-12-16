// Session-scoped edit actions for interview context drafts and reset flows.

import { useCallback } from 'react';

import type {
  InterviewContext,
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';

import { buildPromptContext } from './interviewContextSessionHelpers';
import type { SessionUiState } from './interviewContextSessionState';
import {
  buildJobContextPromptFromInfo,
  buildResumeContextPromptFromInfo,
  buildStructuredGeneratedTitle,
} from './structuredInfoSchemaHelpers';

type UseInterviewContextSessionEditActionsInput = {
  sessionId: string | null;
  currentContext: InterviewContext;
  updateSessionUiState: (
    sessionId: string,
    updater: (current: SessionUiState) => SessionUiState
  ) => void;
  applyContextOverride: (sessionId: string, context: InterviewContext) => void;
  persistContext: (
    sessionId: string,
    context: InterviewContext,
    nextTitle?: string | null
  ) => Promise<boolean>;
};

/**
 * Returns all edit-related callbacks for the session controller.
 */
export const useInterviewContextSessionEditActions = ({
  sessionId,
  currentContext,
  updateSessionUiState,
  applyContextOverride,
  persistContext,
}: UseInterviewContextSessionEditActionsInput) => {
  const onDraftResumeTextChange = useCallback(
    (text: string) => {
      if (!sessionId) {
        return;
      }
      updateSessionUiState(sessionId, current => ({
        ...current,
        draftResumeText: text,
        resumeStatus:
          current.resumeStatus === 'error' ? 'idle' : current.resumeStatus,
      }));
    },
    [sessionId, updateSessionUiState]
  );

  const onDraftJobTextChange = useCallback(
    (text: string) => {
      if (!sessionId) {
        return;
      }
      updateSessionUiState(sessionId, current => ({
        ...current,
        draftJobText: text,
        jobStatus:
          current.jobStatus === 'error' ? 'idle' : current.jobStatus,
      }));
    },
    [sessionId, updateSessionUiState]
  );

  const onResumeChange = useCallback(
    (nextResume: ResumeInfo | null) => {
      onDraftResumeTextChange(nextResume?.rawText ?? '');
    },
    [onDraftResumeTextChange]
  );

  const onJobChange = useCallback(
    (nextJobDescription: JobDescriptionInfo | null) => {
      onDraftJobTextChange(nextJobDescription?.rawText ?? '');
    },
    [onDraftJobTextChange]
  );

  const onStartResumeRawEdit = useCallback(() => {
    if (!sessionId) {
      return;
    }
    updateSessionUiState(sessionId, current => ({
      ...current,
      isResumeRawEditing: true,
      isResumeStructuredEditing: false,
    }));
  }, [sessionId, updateSessionUiState]);

  const onStartJobRawEdit = useCallback(() => {
    if (!sessionId) {
      return;
    }
    updateSessionUiState(sessionId, current => ({
      ...current,
      isJobRawEditing: true,
      isJobStructuredEditing: false,
    }));
  }, [sessionId, updateSessionUiState]);

  const onCancelResumeRawEdit = useCallback(() => {
    if (!sessionId) {
      return;
    }
    updateSessionUiState(sessionId, current => ({
      ...current,
      isResumeRawEditing: false,
      draftResumeText: null,
    }));
  }, [sessionId, updateSessionUiState]);

  const onCancelJobRawEdit = useCallback(() => {
    if (!sessionId) {
      return;
    }
    updateSessionUiState(sessionId, current => ({
      ...current,
      isJobRawEditing: false,
      draftJobText: null,
    }));
  }, [sessionId, updateSessionUiState]);

  const onStartResumeStructuredEdit = useCallback(() => {
    if (!sessionId) {
      return;
    }
    updateSessionUiState(sessionId, current => ({
      ...current,
      isResumeStructuredEditing: true,
    }));
  }, [sessionId, updateSessionUiState]);

  const onStartJobStructuredEdit = useCallback(() => {
    if (!sessionId) {
      return;
    }
    updateSessionUiState(sessionId, current => ({
      ...current,
      isJobStructuredEditing: true,
    }));
  }, [sessionId, updateSessionUiState]);

  const onCancelResumeStructuredEdit = useCallback(() => {
    if (!sessionId) {
      return;
    }
    updateSessionUiState(sessionId, current => ({
      ...current,
      isResumeStructuredEditing: false,
    }));
  }, [sessionId, updateSessionUiState]);

  const onCancelJobStructuredEdit = useCallback(() => {
    if (!sessionId) {
      return;
    }
    updateSessionUiState(sessionId, current => ({
      ...current,
      isJobStructuredEditing: false,
    }));
  }, [sessionId, updateSessionUiState]);

  const onSaveResumeStructuredEdit = useCallback(
    async (extractedInfo: Record<string, unknown>) => {
      if (!sessionId) {
        return;
      }
      const resumeContextPrompt = buildResumeContextPromptFromInfo(extractedInfo);
      const nextResume: ResumeInfo = {
        rawText: currentContext.resume?.rawText ?? '',
        extractedInfo,
        contextPrompt: resumeContextPrompt,
      };
      const nextTitle = buildStructuredGeneratedTitle({
        target: 'resume',
        info: extractedInfo,
        fallback: currentContext.resume?.generatedTitle,
      });
      // Build combined prompt context using both resume and job
      const promptContext = buildPromptContext(nextResume, currentContext.jobDescription);
      applyContextOverride(sessionId, {
        ...currentContext,
        resume: nextResume,
        promptContext,
        compactSummary: '',
      });
      const persisted = await persistContext(sessionId, {
        ...currentContext,
        resume: nextResume,
        promptContext,
        compactSummary: '',
      }, nextTitle);
      if (persisted) {
        updateSessionUiState(sessionId, current => ({
          ...current,
          isResumeStructuredEditing: false,
        }));
      }
    },
    [sessionId, currentContext, applyContextOverride, persistContext, updateSessionUiState]
  );

  const onSaveJobStructuredEdit = useCallback(
    async (extractedInfo: Record<string, unknown>) => {
      if (!sessionId) {
        return;
      }
      const jobContextPrompt = buildJobContextPromptFromInfo(extractedInfo);
      const nextJob: JobDescriptionInfo = {
        rawText: currentContext.jobDescription?.rawText ?? '',
        extractedInfo,
        contextPrompt: jobContextPrompt,
      };
      const nextTitle = buildStructuredGeneratedTitle({
        target: 'job',
        info: extractedInfo,
        fallback: currentContext.jobDescription?.generatedTitle,
      });
      // Build combined prompt context using both resume and job
      const promptContext = buildPromptContext(currentContext.resume, nextJob);
      applyContextOverride(sessionId, {
        ...currentContext,
        jobDescription: nextJob,
        promptContext,
        compactSummary: '',
      });
      const persisted = await persistContext(sessionId, {
        ...currentContext,
        jobDescription: nextJob,
        promptContext,
        compactSummary: '',
      }, nextTitle);
      if (persisted) {
        updateSessionUiState(sessionId, current => ({
          ...current,
          isJobStructuredEditing: false,
        }));
      }
    },
    [sessionId, currentContext, applyContextOverride, persistContext, updateSessionUiState]
  );

  return {
    onDraftResumeTextChange,
    onDraftJobTextChange,
    onResumeChange,
    onJobChange,
    onStartResumeRawEdit,
    onStartJobRawEdit,
    onCancelResumeRawEdit,
    onCancelJobRawEdit,
    onStartResumeStructuredEdit,
    onStartJobStructuredEdit,
    onCancelResumeStructuredEdit,
    onCancelJobStructuredEdit,
    onSaveResumeStructuredEdit,
    onSaveJobStructuredEdit,
  };
};
