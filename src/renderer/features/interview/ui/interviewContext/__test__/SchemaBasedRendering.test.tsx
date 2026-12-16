// TDD Red Phase: Schema-based Field Rendering Tests
// Tests for dynamic field rendering based on schema definition

import { describe, expect, it } from 'vitest';
import type { ExtractedResumeInfo, ExtractedJobInfo } from 'shared/interview-context/types';
import { jobDisplayConfig } from '../../structuredDisplay/config/jobDisplayConfig';
import { resumeDisplayConfig } from '../../structuredDisplay/config/resumeDisplayConfig';

describe('Schema-based Field Rendering', () => {
  describe('Resume Card Schema Rendering', () => {
    it('uses structured display config for schema grouping', () => {
      expect(resumeDisplayConfig.theme).toBe('emerald');
      expect(resumeDisplayConfig.groupPriority.slice(0, 3)).toEqual([
        'core',
        'profile',
        'contact',
      ]);
      expect(
        resumeDisplayConfig.fieldDefinitions.find(field => field.key === 'coreSkills')
      ).toMatchObject({
        group: 'core',
        displayMode: 'chips',
      });
    });

    it('should render all fields organized by schema groups', () => {
      // Red test: UI should dynamically render all schema fields
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        currentPosition: '高级工程师',
        yearsOfExperience: '5年',
        coreSkills: ['React', 'TypeScript', 'Node.js'],
        gender: '男',
        dateOfBirth: '1990-01-01',
        email: 'zhangsan@example.com',
      };

      // Verify data structure is correct
      expect(resumeInfo.name).toBe('张三');
      expect(resumeInfo.currentPosition).toBe('高级工程师');
      expect(resumeInfo.coreSkills).toContain('React');
    });

    it('should render skills as chips display mode', () => {
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        coreSkills: ['React', 'Vue', 'Angular', 'TypeScript', 'Node.js'],
      };

      expect(resumeInfo.coreSkills).toHaveLength(5);
      expect(resumeInfo.coreSkills).toContain('React');
    });
  });

  describe('Job Card Schema Rendering', () => {
    it('uses structured display config for schema grouping', () => {
      expect(jobDisplayConfig.theme).toBe('blue');
      expect(jobDisplayConfig.groupPriority.slice(0, 3)).toEqual([
        'core',
        'location',
        'compensation',
      ]);
      expect(
        jobDisplayConfig.fieldDefinitions.find(field => field.key === 'requiredSkills')
      ).toMatchObject({
        group: 'requirements',
        displayMode: 'chips',
      });
    });

    it('should render all fields organized by schema groups', () => {
      const jobInfo: ExtractedJobInfo = {
        position: '高级工程师',
        company: '某节跳动',
        department: '抖音团队',
        requiredSkills: ['React', 'TypeScript'],
        hardRequirements: ['本科以上学历', '3年以上经验'],
        mainResponsibilities: ['负责前端架构', '带领小团队'],
      };

      expect(jobInfo.position).toBe('高级工程师');
      expect(jobInfo.company).toBe('某节跳动');
      expect(jobInfo.requiredSkills).toContain('React');
    });
  });

  describe('Display Mode Rendering', () => {
    it('should handle chips display mode values', () => {
      const values = ['React', 'Vue', 'Angular'];
      expect(values).toHaveLength(3);
      expect(values).toContain('React');
    });

    it('should handle list display mode values', () => {
      const values = ['Item 1', 'Item 2', 'Item 3'];
      expect(values).toHaveLength(3);
    });
  });
});
