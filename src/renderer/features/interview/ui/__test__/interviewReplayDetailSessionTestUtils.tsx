// Shared helpers for InterviewReplayDetail session-context tests.

import { act } from 'react';
import type { createRoot } from 'react-dom/client';
import type {
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';
import type { InterviewSession } from 'shared/interview-replay/types';

export const createContainer = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  return container;
};

export const cleanup = (
  container: HTMLDivElement,
  root: ReturnType<typeof createRoot>
) => {
  act(() => {
    root.unmount();
  });
  document.body.removeChild(container);
};

export const getResumeTextarea = (container: HTMLDivElement) =>
  container.querySelector(
    '[data-resume-uploader] textarea'
  ) as HTMLTextAreaElement;

export const getJobTextarea = (container: HTMLDivElement) =>
  container.querySelector(
    '[data-job-uploader] textarea'
  ) as HTMLTextAreaElement;

export const createMockSession = (
  id: string,
  metadata: Record<string, unknown> = {}
): InterviewSession => ({
  id,
  title: `测试面试 ${id}`,
  description: '',
  interviewer: '',
  tags: [],
  startedAt: Date.now(),
  endedAt: null,
  metadata,
});

export const createMockResume = (name: string): ResumeInfo => ({
  rawText: `${name}的简历`,
  extractedInfo: { name },
  generatedTitle: `${name}简历`,
  compactSummary: `候选人${name}`,
  contextPrompt: `候选人：${name}`,
});

export const createMockJob = (title: string): JobDescriptionInfo => ({
  rawText: `招聘${title}`,
  extractedInfo: { title },
  generatedTitle: `${title}@公司`,
  compactSummary: `招聘${title}`,
  contextPrompt: `岗位：${title}`,
});
