// TDD Red Phase: Extraction Prompt Tests
// Tests for schema-based extraction prompts

import { describe, expect, it } from 'vitest';
import {
  buildResumeExtractionPrompt,
  getResumeFieldPromptDescription,
} from '../resumePrompt';
import {
  buildJobExtractionPrompt,
  getJobFieldPromptDescription,
} from '../jobPrompt';

describe('Resume Extraction Prompt', () => {
  describe('buildResumeExtractionPrompt', () => {
    it('should include all schema field definitions in prompt', () => {
      const rawText = '简历内容...';
      const prompt = buildResumeExtractionPrompt(rawText);

      expect(prompt).toContain('核心信息');
      expect(prompt).toContain('个人信息');
      expect(prompt).toContain('联系方式');
      expect(prompt).toContain('教育背景');
      expect(prompt).toContain('工作经历');
      expect(prompt).toContain('项目经历');
    });

    it('should include extraction instructions', () => {
      const prompt = buildResumeExtractionPrompt('简历内容');
      expect(prompt).toContain('JSON');
      expect(prompt).toContain('extractedInfo');
    });

    it('should include the raw text to extract from', () => {
      const rawText = '姓名：张三\n职位：工程师';
      const prompt = buildResumeExtractionPrompt(rawText);
      expect(prompt).toContain('姓名：张三');
      expect(prompt).toContain('职位：工程师');
    });

    it('should include field type definitions', () => {
      const prompt = buildResumeExtractionPrompt('简历');
      expect(prompt).toContain('string');
      expect(prompt).toContain('string[]');
    });
  });

  describe('getResumeFieldPromptDescription', () => {
    it('should return description for each field', () => {
      const nameDesc = getResumeFieldPromptDescription('name');
      expect(nameDesc).toContain('姓名');

      const skillsDesc = getResumeFieldPromptDescription('coreSkills');
      expect(skillsDesc).toContain('技能');
    });
  });
});

describe('Job Extraction Prompt', () => {
  describe('buildJobExtractionPrompt', () => {
    it('should include all schema field definitions in prompt', () => {
      const rawText = '岗位描述...';
      const prompt = buildJobExtractionPrompt(rawText);

      expect(prompt).toContain('核心信息');
      expect(prompt).toContain('任职要求');
      expect(prompt).toContain('岗位职责');
      expect(prompt).toContain('业务领域');
    });

    it('should include extraction instructions', () => {
      const prompt = buildJobExtractionPrompt('岗位描述');
      expect(prompt).toContain('JSON');
      expect(prompt).toContain('extractedInfo');
    });

    it('should include the raw text to extract from', () => {
      const rawText = '职位：高级工程师\n公司：某节跳动';
      const prompt = buildJobExtractionPrompt(rawText);
      expect(prompt).toContain('职位：高级工程师');
      expect(prompt).toContain('某节跳动');
    });
  });

  describe('getJobFieldPromptDescription', () => {
    it('should return description for each field', () => {
      const positionDesc = getJobFieldPromptDescription('position');
      expect(positionDesc).toContain('职位');

      const requirementsDesc = getJobFieldPromptDescription('hardRequirements');
      expect(requirementsDesc).toContain('要求');
    });
  });
});
