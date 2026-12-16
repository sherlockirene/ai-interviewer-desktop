// Session-scoped helpers for interview context persistence and display.

import { buildInterviewPromptContext } from 'shared/interview-context/promptContext';
import type {
  InterviewContext,
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';

/**
 * Returns whether the current title should be replaced by an AI-generated one.
 */
export const shouldAutoUpdateTitle = (title: string | undefined): boolean => {
  if (!title || title.trim() === '') {
    return true;
  }

  const trimmedTitle = title.trim();
  if (/^\d{4}[-/]\d{2}[-/]\d{2}/.test(trimmedTitle)) {
    return true;
  }
  if (trimmedTitle.includes('未命名')) {
    return true;
  }
  if (/^Interview\s+\d{4}/i.test(trimmedTitle)) {
    return true;
  }
  return /^\s*$/.test(trimmedTitle);
};

const readTextField = (
  info: Record<string, unknown> | undefined,
  fields: string[]
): string => {
  if (!info) {
    return '';
  }
  for (const field of fields) {
    const value = info[field];
    if (typeof value !== 'string') {
      continue;
    }
    const trimmedValue = value.trim();
    if (trimmedValue) {
      return trimmedValue;
    }
  }
  return '';
};

/**
 * Chooses the best generated title from extracted resume and job data.
 */
export const buildAutoTitle = (
  resume:
    | Pick<ResumeInfo, 'extractedInfo' | 'generatedTitle'>
    | null
    | undefined,
  job:
    | Pick<JobDescriptionInfo, 'extractedInfo' | 'generatedTitle'>
    | null
    | undefined
): string | null => {
  const candidateName = readTextField(resume?.extractedInfo, [
    'name',
    'candidateName',
  ]);
  const company = readTextField(job?.extractedInfo, ['company']);
  const position =
    readTextField(job?.extractedInfo, ['title', 'position', 'jobTitle']) ||
    readTextField(resume?.extractedInfo, [
      'targetPosition',
      'currentPosition',
      'position',
      'title',
    ]);
  const combinedParts = [candidateName, company, position].filter(
    (part): part is string => part.length > 0
  );
  if (combinedParts.length >= 2) {
    return combinedParts.join(' · ');
  }
  if (job?.generatedTitle && job.generatedTitle !== '未命名面试') {
    return job.generatedTitle;
  }
  if (resume?.generatedTitle && resume.generatedTitle !== '未命名面试') {
    return resume.generatedTitle;
  }
  return null;
};

/**
 * Allows default titles and previous auto-generated titles to be upgraded.
 */
export const shouldApplyAutoTitle = (input: {
  currentTitle: string | undefined;
  previousContext?: InterviewContext;
  nextTitle: string | null;
}): boolean => {
  if (!input.nextTitle) {
    return false;
  }
  if (shouldAutoUpdateTitle(input.currentTitle)) {
    return true;
  }
  const currentTitle = input.currentTitle?.trim();
  if (!currentTitle) {
    return true;
  }
  const previousTitle = buildAutoTitle(
    input.previousContext?.resume,
    input.previousContext?.jobDescription
  );
  return Boolean(previousTitle && previousTitle === currentTitle);
};

/**
 * Builds the session-level prompt context injected into later AI requests.
 */
export const buildPromptContext = (
  resume: ResumeInfo | undefined,
  jobDescription: JobDescriptionInfo | undefined
): string => buildInterviewPromptContext(resume, jobDescription);

/**
 * Parses interview context from session metadata.
 */
export const readInterviewContextFromMetadata = (
  metadata: Record<string, unknown> | undefined
): InterviewContext => {
  const rawContext = metadata?.interviewContext;
  if (
    !rawContext ||
    typeof rawContext !== 'object' ||
    Array.isArray(rawContext)
  ) {
    return {};
  }

  const context = rawContext as {
    resume?: ResumeInfo;
    jobDescription?: JobDescriptionInfo;
    compactSummary?: string;
    promptContext?: string;
  };

  return {
    resume: context.resume,
    jobDescription: context.jobDescription,
    compactSummary: context.compactSummary ?? '',
    promptContext: context.promptContext ?? '',
  };
};

/**
 * Returns true when interview context contains any meaningful data to persist.
 */
export const hasInterviewContextData = (context: InterviewContext): boolean =>
  Boolean(
    context.resume ||
      context.jobDescription ||
      context.compactSummary?.trim() ||
      context.promptContext?.trim()
  );

/**
 * Replaces the interviewContext field inside session metadata.
 */
export const mergeInterviewContextMetadata = (
  metadata: Record<string, unknown> | undefined,
  context: InterviewContext
): Record<string, unknown> => {
  const baseMetadata = metadata ?? {};
  const { interviewContext: _unused, ...rest } = baseMetadata;

  if (!hasInterviewContextData(context)) {
    return rest;
  }

  return {
    ...rest,
    interviewContext: context,
  };
};
