// Type tests for interview-context types
// These tests verify type compilation and field access

import { describe, it, expectTypeOf } from 'vitest';
import type {
  InterviewContext,
  ResumeInfo,
  JobDescriptionInfo,
  ExtractedResumeInfo,
  ExtractedJobInfo,
} from '../types';

describe('InterviewContext Types', () => {
  describe('InterviewContext', () => {
    it('should have correct structure', () => {
      expectTypeOf<InterviewContext>().toHaveProperty('resume');
      expectTypeOf<InterviewContext>().toHaveProperty('jobDescription');
      expectTypeOf<InterviewContext>().toHaveProperty('compactSummary');
    });

    it('should allow partial fields', () => {
      const context: InterviewContext = {
        resume: undefined,
        jobDescription: undefined,
        compactSummary: undefined,
      };
      expectTypeOf(context).toMatchTypeOf<InterviewContext>();
    });
  });

  describe('ResumeInfo', () => {
    it('should have correct structure', () => {
      expectTypeOf<ResumeInfo>().toHaveProperty('rawText');
      expectTypeOf<ResumeInfo>().toHaveProperty('extractedInfo');
    });

    it('should allow string rawText', () => {
      const resume: ResumeInfo = {
        rawText: 'My resume content',
        extractedInfo: undefined,
      };
      expectTypeOf(resume.rawText).toBeString();
      expectTypeOf(resume).toMatchTypeOf<ResumeInfo>();
    });
  });

  describe('JobDescriptionInfo', () => {
    it('should have correct structure', () => {
      expectTypeOf<JobDescriptionInfo>().toHaveProperty('rawText');
      expectTypeOf<JobDescriptionInfo>().toHaveProperty('extractedInfo');
    });

    it('should allow string rawText', () => {
      const job: JobDescriptionInfo = {
        rawText: 'Job description content',
        extractedInfo: undefined,
      };
      expectTypeOf(job.rawText).toBeString();
      expectTypeOf(job).toMatchTypeOf<JobDescriptionInfo>();
    });
  });

  describe('ExtractedResumeInfo', () => {
    it('should support dynamic string fields', () => {
      const extracted: ExtractedResumeInfo = {
        skills: 'TypeScript, React',
        experience: '5 years',
      };
      expectTypeOf(extracted.skills).toEqualTypeOf<unknown>();
      expectTypeOf(extracted).toMatchTypeOf<ExtractedResumeInfo>();
    });

    it('should support dynamic string array fields', () => {
      const extracted: ExtractedResumeInfo = {
        skills: ['TypeScript', 'React'],
        education: ['BS Computer Science'],
      };
      expectTypeOf(extracted.skills).toEqualTypeOf<unknown>();
      expectTypeOf(extracted).toMatchTypeOf<ExtractedResumeInfo>();
    });

    it('should support mixed field types', () => {
      const extracted: ExtractedResumeInfo = {
        name: 'John Doe',
        skills: ['TypeScript', 'React', 'Node.js'],
        summary: 'Full stack developer',
      };
      expectTypeOf(extracted).toMatchTypeOf<ExtractedResumeInfo>();
    });
  });

  describe('ExtractedJobInfo', () => {
    it('should support dynamic string fields', () => {
      const extracted: ExtractedJobInfo = {
        company: 'Tech Corp',
        position: 'Senior Developer',
      };
      expectTypeOf(extracted.company).toEqualTypeOf<unknown>();
      expectTypeOf(extracted).toMatchTypeOf<ExtractedJobInfo>();
    });

    it('should support dynamic string array fields', () => {
      const extracted: ExtractedJobInfo = {
        requirements: ['5+ years experience', 'TypeScript'],
        benefits: ['Health insurance', 'Remote work'],
      };
      expectTypeOf(extracted.requirements).toEqualTypeOf<unknown>();
      expectTypeOf(extracted).toMatchTypeOf<ExtractedJobInfo>();
    });

    it('should support mixed field types', () => {
      const extracted: ExtractedJobInfo = {
        company: 'Tech Corp',
        position: 'Senior Developer',
        requirements: ['TypeScript', 'React', 'Node.js'],
        description: 'Join our amazing team',
      };
      expectTypeOf(extracted).toMatchTypeOf<ExtractedJobInfo>();
    });
  });

  describe('Integration', () => {
    it('should allow complete InterviewContext with all fields', () => {
      const context: InterviewContext = {
        resume: {
          rawText: 'My resume',
          extractedInfo: {
            name: 'John Doe',
            skills: ['TypeScript', 'React'],
          },
        },
        jobDescription: {
          rawText: 'Job description',
          extractedInfo: {
            company: 'Tech Corp',
            requirements: ['5+ years experience'],
          },
        },
        compactSummary: 'Candidate with 5 years experience applying for Senior Developer at Tech Corp',
      };
      expectTypeOf(context).toMatchTypeOf<InterviewContext>();
    });

    it('should allow InterviewContext with only resume', () => {
      const context: InterviewContext = {
        resume: {
          rawText: 'My resume',
          extractedInfo: {
            name: 'John Doe',
          },
        },
        jobDescription: undefined,
        compactSummary: undefined,
      };
      expectTypeOf(context).toMatchTypeOf<InterviewContext>();
    });

    it('should allow InterviewContext with only job description', () => {
      const context: InterviewContext = {
        resume: undefined,
        jobDescription: {
          rawText: 'Job description',
          extractedInfo: {
            company: 'Tech Corp',
          },
        },
        compactSummary: undefined,
      };
      expectTypeOf(context).toMatchTypeOf<InterviewContext>();
    });
  });
});
