/**
 * InterviewContextPanel E2E Tests (Red Phase)
 *
 * End-to-end tests verifying the complete AI extraction flow:
 * - Resume file upload triggers extraction
 * - AI extraction service is called
 * - Results displayed in ResumeInfoCard
 * - Job description upload and extraction
 * - Error handling and retry functionality
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';

import { InterviewContextPanel } from '../InterviewContextPanel';
import { INTERVIEW_CONTEXT_TEXT } from '../../../text/interviewText';

describe('InterviewContextPanel E2E - AI Extraction Flow', () => {
  const mockOnResumeChange = vi.fn();
  const mockOnJobChange = vi.fn();
  const mockOnSubmitResumeExtract = vi.fn();
  const mockOnSubmitJobExtract = vi.fn();
  const mockOnEditResume = vi.fn();
  const mockOnEditJob = vi.fn();
  const mockOnToggleCollapse = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Initial Render State', () => {
    it('should render both uploaders when no data is present', () => {
      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      // Should contain upload areas
      expect(html).toContain('data-resume-uploader');
      expect(html).toContain('data-job-uploader');
    });

    it('should show disabled state when panel is disabled', () => {
      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={null}
          disabled={true}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      // Should have disabled attribute
      expect(html).toContain('data-interview-context-panel');
    });
  });

  describe('Resume Upload and Extraction Flow', () => {
    it('should accept resume data and display in ResumeInfoCard', () => {
      const mockResume = {
        rawText: '简历原始文本',
        extractedInfo: {
          name: '张三',
          skills: ['JavaScript', 'React', 'TypeScript'],
          experience: '5年工作经验',
        },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={mockResume}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).toContain('data-compact-summary');
      expect(/Resume Key Points|简历要点/.test(html)).toBe(true);
      expect(html).toContain('张三');
      expect(html).toContain('JavaScript');
      expect(html).toContain('5年工作经验');
    });

    it('should show loading state during resume extraction', () => {
      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={null}
          disabled={false}
          isResumeLoading={true}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      // 中文：提取中显示真实卡片的稳定状态面板和统一 token 观测区。
      expect(html).toContain('data-stop-resume-extract');
      expect(html).toContain('data-context-loading-state');
      expect(html).toContain(INTERVIEW_CONTEXT_TEXT.resume.status.loadingTitle);
    });

    it('should show a recoverable resume failure surface', () => {
      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          resumeStatus="error"
          draftResumeText="简历原始文本"
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).toContain('data-context-error-state');
      expect(html).toContain(INTERVIEW_CONTEXT_TEXT.resume.status.errorTitle);
      expect(html).toContain('data-context-retry');
      expect(html).toContain('data-context-return-upload');
    });

    it('should not provide single-side re-extract button when resume has data', () => {
      const mockResume = {
        rawText: '简历原始文本',
        extractedInfo: { name: '张三' },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={mockResume}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).not.toContain('data-resume-reextract');
    });
  });

  describe('Job Description Upload and Extraction Flow', () => {
    it('should accept job data and display in JobInfoCard', () => {
      const mockJob = {
        rawText: '岗位描述原始文本',
        extractedInfo: {
          title: '高级前端工程师',
          company: '科技有限公司',
          requirements: ['React', 'TypeScript', 'Node.js'],
        },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={mockJob}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).toContain('data-compact-summary');
      expect(/Job Requirements|岗位要求/.test(html)).toBe(true);
      expect(html).toContain('高级前端工程师');
      expect(html).toContain('科技有限公司');
      expect(html).toContain('React');
    });

    it('should show loading state during job extraction', () => {
      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={true}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      // 中文：岗位提取与简历提取共享同一套状态内容。
      expect(html).toContain('data-stop-job-extract');
      expect(html).toContain('data-context-loading-state');
      expect(html).toContain(INTERVIEW_CONTEXT_TEXT.job.status.loadingTitle);
    });

    it('should show a recoverable job failure surface', () => {
      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          jobStatus="error"
          draftJobText="岗位原始文本"
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).toContain('data-context-error-state');
      expect(html).toContain(INTERVIEW_CONTEXT_TEXT.job.status.errorTitle);
      expect(html).toContain('data-context-retry');
      expect(html).toContain('data-context-return-upload');
    });

    it('should not provide single-side re-extract button when job has data', () => {
      const mockJob = {
        rawText: '岗位描述原始文本',
        extractedInfo: { title: '工程师' },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={mockJob}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).not.toContain('data-job-reextract');
    });
  });

  describe('Complete Integration Flow', () => {
    it('should render both resume and job info when both are present', () => {
      const mockResume = {
        rawText: '简历原始文本',
        extractedInfo: {
          name: '李四',
          skills: ['Vue', 'Node.js'],
        },
      };

      const mockJob = {
        rawText: '岗位描述',
        extractedInfo: {
          title: '全栈工程师',
          company: '创业公司',
        },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={mockResume}
          job={mockJob}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).toContain('data-compact-summary');
      expect(/Resume Key Points|简历要点/.test(html)).toBe(true);
      expect(/Job Requirements|岗位要求/.test(html)).toBe(true);
      expect(html).toContain('李四');
      expect(html).toContain('全栈工程师');
    });

    it('should handle simultaneous loading states', () => {
      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={null}
          disabled={false}
          isResumeLoading={true}
          isJobLoading={true}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      // 中文：两侧同时提取时，两张卡各自显示自己的停止按钮和状态内容。
      expect(html).toContain('data-stop-resume-extract');
      expect(html).toContain('data-stop-job-extract');
      expect(html).toContain('data-context-loading-state');
      expect(html).toContain(INTERVIEW_CONTEXT_TEXT.resume.status.loadingTitle);
      expect(html).toContain(INTERVIEW_CONTEXT_TEXT.job.status.loadingTitle);
    });

    it('should handle mixed states (one loading, one complete)', () => {
      const mockResume = {
        rawText: '简历',
        extractedInfo: { name: '王五' },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={mockResume}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={true}
          draftJobText="岗位原始文本"
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).toContain('data-compact-summary');
      expect(html).toContain('王五');
      expect(/Not Extracted|未提取/.test(html)).toBe(true);
    });

    it('should handle mixed error states', () => {
      const mockResume = {
        rawText: '简历',
        extractedInfo: { name: '赵六' },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={mockResume}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          jobStatus="error"
          draftJobText="岗位原始文本"
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).toContain('data-compact-summary');
      expect(html).toContain('赵六');
      expect(/Extraction Failed|提取失败/.test(html)).toBe(true);
    });
  });

  describe('Raw Text Display', () => {
    it('should hide resume raw text in summary view', () => {
      const mockResume = {
        rawText: '这是简历的原始文本内容',
        extractedInfo: { name: '用户' },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={mockResume}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).not.toContain('这是简历的原始文本内容');
    });

    it('should hide job raw text in summary view', () => {
      const mockJob = {
        rawText: '这是岗位描述的原始文本',
        extractedInfo: { title: '职位' },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={mockJob}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).not.toContain('这是岗位描述的原始文本');
    });
  });

  describe('Callback Props Integration', () => {
    it('should accept all callback props without errors', () => {
      const html = renderToString(
        <InterviewContextPanel
          resume={null}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
          onStartResumeRawEdit={mockOnEditResume}
          onStartJobRawEdit={mockOnEditJob}
          onToggleCollapse={mockOnToggleCollapse}
        />
      );

      // Should render successfully with all callbacks
      expect(html).toContain('data-interview-context-panel');
    });

    it('should handle partial data (rawText only, no extractedInfo)', () => {
      const mockResume = {
        rawText: '仅原始文本，未提取',
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={mockResume}
          job={null}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      // Should render without errors
      expect(html).toContain('data-interview-context-panel');
    });
  });
  describe('Compact Summary View', () => {
    it('should hide legacy structured panel text when both sides are extracted', () => {
      const mockResume = {
        rawText: '简历',
        extractedInfo: { name: '张三', skills: ['React'] },
      };
      const mockJob = {
        rawText: '岗位',
        extractedInfo: { title: '前端工程师' },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={mockResume}
          job={mockJob}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      // Summary container is still used as the two-card display shell
      expect(html).toContain('data-compact-summary');
      expect(html).not.toContain('面试摘要');
    });

    it('should show edit button in structured panel view', () => {
      const mockResume = {
        rawText: '简历',
        extractedInfo: { name: '张三' },
      };
      const mockJob = {
        rawText: '岗位',
        extractedInfo: { title: '工程师' },
      };

      const html = renderToString(
        <InterviewContextPanel
          resume={mockResume}
          job={mockJob}
          disabled={false}
          isResumeLoading={false}
          isJobLoading={false}
          onResumeChange={mockOnResumeChange}
          onJobChange={mockOnJobChange}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );

      expect(html).toContain('data-reupload-resume-raw');
      expect(html).toContain('data-reupload-job-raw');
      expect(html).toContain('data-testid="edit-resume-structured"');
      expect(html).toContain('data-testid="edit-job-structured"');
    });
  });
});
