import { describe, expect, it } from 'vitest';

import type { InterviewContext } from 'shared/interview-context/types';
import { buildInterviewPromptContextFromExtractedInfo } from 'shared/interview-context/promptContext';

import {
  createSessionProjection,
  createSessionUiState,
  normalizeJobDescriptionInfo,
  normalizeResumeInfo,
} from '../interviewContextSessionState';

describe('interviewContextSessionState', () => {
  it('derives success status from extracted context while keeping draft overrides', () => {
    const currentContext: InterviewContext = {
      resume: {
        rawText: '库里的简历',
        extractedInfo: { name: '李四' },
        compactSummary: '李四，资深前端',
      },
      jobDescription: {
        rawText: '库里的岗位',
        extractedInfo: { title: '高级前端' },
        compactSummary: '招聘高级前端',
      },
      compactSummary: '李四，资深前端 → 招聘高级前端',
    };

    const currentUiState = {
      ...createSessionUiState(),
      draftResumeText: '正在编辑的简历',
      draftJobText: '正在编辑的岗位',
    };

    const projection = createSessionProjection({
      sessionId: 'session-a',
      context: currentContext,
      uiState: currentUiState,
    });

    expect(projection.resumeStatus).toBe('success');
    expect(projection.jobStatus).toBe('success');
    expect(projection.draftResumeText).toBe('正在编辑的简历');
    expect(projection.draftJobText).toBe('正在编辑的岗位');
    expect(projection.currentExtractionSessionId).toBeNull();
    expect(projection.compactSummary).toBe('');
  });

  it('persists model summaries and extraction quality while rebuilding prompt context locally', () => {
    const resumeQuality = {
      contractVersion: 'resume-context-quality-v1',
      state: 'partial' as const,
      corePercentage: 20,
      groups: [],
      acceptedPaths: ['name'],
      extensionPaths: [],
    };
    const normalizedResume = normalizeResumeInfo('原始简历', {
      extractedInfo: {
        name: '张三',
        experience: '5年前端经验',
        skills: ['React', 'TypeScript'],
      },
      generatedTitle: '候选人简历',
      compactSummary: '模型返回的旧摘要',
      contextPrompt: '模型返回的旧上下文',
      quality: resumeQuality,
    });
    const normalizedJob = normalizeJobDescriptionInfo('原始岗位', {
      extractedInfo: {
        company: '某节跳动',
        position: '高级前端工程师',
        requiredSkills: ['React', 'TypeScript'],
      },
      generatedTitle: '高级前端工程师@某节跳动',
      compactSummary: '模型返回的岗位摘要',
      contextPrompt: '模型返回的岗位上下文',
    });

    expect(normalizedResume.compactSummary).toBe('模型返回的旧摘要');
    expect(normalizedResume.extractionQuality).toEqual(resumeQuality);
    expect(normalizedResume.contextPrompt).not.toBe('模型返回的旧上下文');
    expect(normalizedResume.contextPrompt).toContain('张三');
    expect(normalizedJob.compactSummary).toBe('模型返回的岗位摘要');
    expect(normalizedJob.contextPrompt).not.toBe('模型返回的岗位上下文');
  });

  it('持久化上下文使用共享的本地 contextPrompt 生成入口', () => {
    const extractedInfo = {
      /** 结构字段中的有效数字 0 也必须进入本地上下文。 */
      age: 0,
      /** false 是有效结构值，不能被持久化 Prompt 生成器丢弃。 */
      activelySeeking: false,
      name: '张三',
    };
    const expectedPrompt = buildInterviewPromptContextFromExtractedInfo(
      'resume',
      extractedInfo
    );

    const normalizedResume = normalizeResumeInfo('原始简历', {
      extractedInfo,
      generatedTitle: '候选人简历',
      compactSummary: '候选人张三',
      contextPrompt: '模型返回的旧上下文',
    });

    expect(normalizedResume.contextPrompt).toBe(expectedPrompt);
  });

  it('prefers in-flight resume preview while extraction is loading', () => {
    const currentContext: InterviewContext = {
      resume: {
        rawText: '库里的简历',
        extractedInfo: { name: '旧候选人' },
      },
    };

    const currentUiState = {
      ...createSessionUiState(),
      resumeStatus: 'loading' as const,
      resumePreview: {
        rawText: '流式中的简历',
        extractedInfo: { name: '张三' },
        compactSummary: '张三',
      },
    };

    const projection = createSessionProjection({
      sessionId: 'session-a',
      context: currentContext,
      uiState: currentUiState,
    });

    expect(projection.resume?.rawText).toBe('流式中的简历');
    expect(projection.resume?.extractedInfo).toEqual({ name: '张三' });
    expect(projection.resumeStatus).toBe('loading');
  });

  it('initializes extraction performance fields as null', () => {
    const uiState = createSessionUiState();
    expect(uiState.resumePerformance).toBeNull();
    expect(uiState.jobPerformance).toBeNull();
  });

  // TDD Red Phase: reasoning field support tests
  it('should pass reasoning through normalizeResumeInfo', () => {
    const normalizedResume = normalizeResumeInfo('原始简历', {
      extractedInfo: { name: '张三' },
      generatedTitle: '候选人简历',
      compactSummary: '候选人简介',
      contextPrompt: '上下文',
      reasoning: '让我分析这份简历：候选人主要使用 React 技术栈...',
    });

    // Red test: reasoning should be passed through to ResumeInfo
    expect(normalizedResume.reasoning).toBe('让我分析这份简历：候选人主要使用 React 技术栈...');
  });

  it('should have undefined reasoning in normalizeResumeInfo when not provided', () => {
    const normalizedResume = normalizeResumeInfo('原始简历', {
      extractedInfo: { name: '李四' },
      generatedTitle: '候选人简历',
      compactSummary: '候选人简介',
      contextPrompt: '上下文',
    });

    // Red test: reasoning should be undefined when not provided
    expect(normalizedResume.reasoning).toBeUndefined();
  });

  it('should pass reasoning through normalizeJobDescriptionInfo', () => {
    const normalizedJob = normalizeJobDescriptionInfo('原始岗位', {
      extractedInfo: { company: '某节跳动' },
      generatedTitle: '岗位@公司',
      compactSummary: '岗位简介',
      contextPrompt: '上下文',
      reasoning: '让我分析这个岗位：主要要求是...',
    });

    // Red test: reasoning should be passed through to JobDescriptionInfo
    expect(normalizedJob.reasoning).toBe('让我分析这个岗位：主要要求是...');
  });
});
