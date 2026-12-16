// Shared test helpers for InterviewContextPanel test suites.

import { act } from 'react';
import type { createRoot } from 'react-dom/client';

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

export const mockResumeInfo = {
  rawText: '简历原始文本',
  extractedInfo: {
    name: '张三',
    skills: ['JavaScript', 'React', 'TypeScript'],
    experience: '5年工作经验',
  },
};

export const mockJobInfo = {
  rawText: '岗位描述原始文本',
  extractedInfo: {
    title: '高级前端工程师',
    company: '科技有限公司',
    requirements: ['React', 'TypeScript', 'Node.js'],
  },
};
