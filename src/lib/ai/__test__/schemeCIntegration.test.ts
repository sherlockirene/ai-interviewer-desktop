// TDD Red Phase: Scheme C Integration Tests
// Tests for integrating Schema-based extraction into existing flow

import { describe, expect, it } from 'vitest';
import type { ExtractedResumeInfo, ExtractedJobInfo } from '../../../shared/interview-context/types';
import {
  adaptResumeToSchema,
  buildResumeContextPromptFromSchema,
} from '../extraction/adapters/resumeAdapter';
import {
  adaptJobToSchema,
  buildJobContextPromptFromSchema,
} from '../extraction/adapters/jobAdapter';
import { buildResumeExtractionPrompt } from '../extraction/prompts/resumePrompt';

describe('Scheme C Integration - Resume', () => {
  describe('Adapter should normalize AI response', () => {
    it('should map position to currentPosition via adapter', () => {
      // Simulate AI response with legacy field name
      const aiResponse = {
        name: '张三',
        position: '高级工程师', // Legacy field name
        skills: ['React', 'Vue'],
      };

      const result = adaptResumeToSchema(aiResponse);

      // Should be mapped to schema field
      expect(result.currentPosition).toBe('高级工程师');
      expect(result.coreSkills).toEqual(['React', 'Vue']);
    });

    it('should merge skills from multiple sources', () => {
      const aiResponse = {
        name: '李四',
        skills: ['React', 'Vue'],           // Legacy
        core_skills: ['React', 'TypeScript'], // Another legacy
      };

      const result = adaptResumeToSchema(aiResponse);

      // Should merge and deduplicate
      expect(result.coreSkills).toContain('React');
      expect(result.coreSkills).toContain('Vue');
      expect(result.coreSkills).toContain('TypeScript');
    });
  });

  describe('ExtractionService should use new prompt', () => {
    it('should use schema-based prompt in extraction', async () => {
      const prompt = buildResumeExtractionPrompt('姓名：张三');

      // Should include schema field definitions
      expect(prompt).toContain('coreSkills');
      expect(prompt).toContain('currentPosition');
      expect(prompt).toContain('name');
      expect(prompt).toContain('张三');
    });
  });
});

describe('Scheme C Integration - Job', () => {
  describe('Adapter should normalize AI response', () => {
    it('should map title to position via adapter', () => {
      const aiResponse = {
        title: '高级工程师', // Legacy field name
        company: '某节跳动',
        skills: ['React', 'TypeScript'],
      };

      const result = adaptJobToSchema(aiResponse);

      expect(result.position).toBe('高级工程师');
      expect(result.requiredSkills).toEqual(['React', 'TypeScript']);
    });
  });
});

describe('Scheme C Integration - End to End', () => {
  it('should extract and normalize resume with full schema', async () => {
    // Simulate full AI extraction result
    const aiExtractedInfo: ExtractedResumeInfo = {
      name: '张三',
      currentPosition: '高级工程师',
      yearsOfExperience: '5年',
      coreSkills: ['React', 'TypeScript', 'Node.js'],
      gender: '男',
      dateOfBirth: '1990-01-01',
      email: 'zhangsan@example.com',
      education: ['本科 - 清华大学'],
      workExperience: ['某节跳动 2020-2023'],
    };

    const contextPrompt = buildResumeContextPromptFromSchema(aiExtractedInfo);

    // Should include all schema fields
    expect(contextPrompt).toContain('张三');
    expect(contextPrompt).toContain('高级工程师');
    expect(contextPrompt).toContain('React');
  });

  it('should extract and normalize job with full schema', async () => {
    const aiExtractedInfo: ExtractedJobInfo = {
      position: '高级工程师',
      company: '某节跳动',
      department: '抖音团队',
      requiredSkills: ['React', 'TypeScript'],
      hardRequirements: ['本科以上学历', '3年以上经验'],
      mainResponsibilities: ['负责前端架构', '带领小团队'],
    };

    const contextPrompt = buildJobContextPromptFromSchema(aiExtractedInfo);

    expect(contextPrompt).toContain('高级工程师');
    expect(contextPrompt).toContain('某节跳动');
    expect(contextPrompt).toContain('React');
  });
});

describe('Scheme C Integration - Backward Compatibility', () => {
  it('should handle AI returning both old and new field names', () => {
    const aiResponse = {
      name: '王五',
      position: '工程师',          // Old field
      currentPosition: '高级工程师', // New field
      skills: ['Vue'],             // Old field
      coreSkills: ['React'],       // New field
    };

    const result = adaptResumeToSchema(aiResponse);

    // Should prefer new field names when both exist
    expect(result.currentPosition).toBe('高级工程师');
    expect(result.coreSkills).toContain('Vue');
    expect(result.coreSkills).toContain('React');
  });
});
