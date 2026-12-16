// TDD Red Phase: Schema Adapter Tests
// Tests for converting AI response to schema-based extractedInfo

import { describe, expect, it } from 'vitest';
import type { ExtractedResumeInfo, ExtractedJobInfo } from 'shared/interview-context/types';
import {
  adaptResumeToSchema,
  buildResumeContextPromptFromSchema,
} from '../resumeAdapter';
import {
  adaptJobToSchema,
  buildJobContextPromptFromSchema,
} from '../jobAdapter';

describe('Resume Schema Adapter', () => {
  describe('adaptResumeToSchema', () => {
    it('should map legacy AI response fields to schema fields', () => {
      const aiResponse = {
        name: '张三',
        candidateName: '张三（别名）',
        position: '高级前端工程师',
        targetPosition: '前端架构师',
        experience: '5年',
        yearsOfExperience: '5年工作经验',
        skills: ['React', 'Vue', 'TypeScript'],
        core_skills: ['React', 'Node.js'],
        education: '本科',
        workExperience: ['公司A 3年', '公司B 2年'],
      };

      const result = adaptResumeToSchema(aiResponse);

      expect(result.name).toBe('张三');
      expect(result.currentPosition).toBe('高级前端工程师');
      expect(result.targetPosition).toBe('前端架构师');
      expect(result.yearsOfExperience).toBe('5年工作经验');
      expect(result.coreSkills).toContain('React');
    });

    it('should handle missing optional fields gracefully', () => {
      const minimalResponse = { name: '李四' };
      const result = adaptResumeToSchema(minimalResponse);
      expect(result.name).toBe('李四');
      expect(result.currentPosition).toBeUndefined();
    });

    it('should normalize array values and remove duplicates', () => {
      const aiResponse = {
        name: '王五',
        skills: ['React', 'React', 'Vue'],
        projects: ['项目A', '项目B', '项目A'],
      };
      const result = adaptResumeToSchema(aiResponse);
      expect(result.coreSkills).toEqual(['React', 'Vue']);
    });

    it('should keep project experience deduplication in the resume adapter', () => {
      const aiResponse = {
        projectExperience: ['项目A', '项目A'],
      };

      const result = adaptResumeToSchema(aiResponse);

      expect(result.projectExperience).toEqual(['项目A']);
    });

    it('should trim whitespace from string values', () => {
      const aiResponse = { name: '  赵六  ', position: '  工程师  ' };
      const result = adaptResumeToSchema(aiResponse);
      expect(result.name).toBe('赵六');
      expect(result.currentPosition).toBe('工程师');
    });

    it('should flatten grouped nested resume payloads into schema top-level fields', () => {
      const aiResponse = {
        coreInfo: {
          name: '简小历',
          currentPosition: '教师/老师',
          yearsOfExperience: '3年',
          coreSkills: ['英语', '沟通'],
        },
        personalInfo: {
          dateOfBirth: '1992-01-01',
          age: 27,
          location: '北京',
          hometown: '北京',
        },
        contactInfo: {
          phone: '13612346723',
          email: 'yxh@jianliben.com',
        },
        jobIntention: {
          targetPosition: '教师/老师',
          targetIndustry: '教育',
          jobType: '全职',
        },
        selfEvaluation: ['表达能力强', '授课经验丰富'],
        professionalSkills: {
          certifications: ['英语八级'],
          languages: ['英语'],
          awards: ['一等奖学金'],
        },
        education: [
          {
            school: '北京大学',
            degree: '硕士',
            major: '英语专业',
            graduationYear: '2015',
          },
        ],
      };

      const result = adaptResumeToSchema(aiResponse);

      expect(result.name).toBe('简小历');
      expect(result.currentPosition).toBe('教师/老师');
      expect(result.yearsOfExperience).toBe('3年');
      expect(result.coreSkills).toEqual(['英语', '沟通']);
      expect(result.location).toBe('北京');
      expect(result.phone).toBe('13612346723');
      expect(result.targetPosition).toBe('教师/老师');
      expect(result.strengths).toEqual(['表达能力强', '授课经验丰富']);
      expect(result.certifications).toEqual(['英语八级']);
      expect(result.languages).toEqual(['英语']);
      expect(result.awards).toEqual(['一等奖学金']);
      expect(result.education).toEqual([
        {
          school: '北京大学',
          degree: '硕士',
          major: '英语专业',
          graduationYear: '2015',
        },
      ]);
    });
  });

  describe('buildResumeContextPrompt', () => {
    it('should build context prompt from schema-based info', () => {
      const info: ExtractedResumeInfo = {
        name: '张三',
        currentPosition: '高级工程师',
        yearsOfExperience: '5年',
        coreSkills: ['React', 'TypeScript'],
      };
      const prompt = buildResumeContextPromptFromSchema(info);
      expect(prompt).toContain('候选人上下文');
      expect(prompt).toContain('张三');
    });
  });
});

describe('Job Schema Adapter', () => {
  describe('adaptJobToSchema', () => {
    it('should map legacy AI response fields to schema fields', () => {
      const aiResponse = {
        title: '高级前端工程师',
        company: '某节跳动',
        department: '抖音团队',
        skills: ['React', 'TypeScript'],
        requirements: ['本科以上学历'],
      };
      const result = adaptJobToSchema(aiResponse);
      expect(result.position).toBe('高级前端工程师');
      expect(result.company).toBe('某节跳动');
    });

    it('should normalize array values and remove duplicates', () => {
      const aiResponse = {
        position: '工程师',
        company: '某公司',
        skills: ['React', 'React', 'Vue'],
      };
      const result = adaptJobToSchema(aiResponse);
      expect(result.requiredSkills).toEqual(['React', 'Vue']);
    });

    it('保留岗位原生 techStack 并与 requiredSkills 分离', () => {
      // 关键测试输入：原生任务字段分别表示任职技能和岗位技术栈。
      const result = adaptJobToSchema({
        requiredSkills: ['C++'],
        techStack: ['Linux', 'Docker'],
      });

      expect(result.requiredSkills).toEqual(['C++']);
      expect(result.techStack).toEqual(['Linux', 'Docker']);
    });
  });

  describe('buildJobContextPrompt', () => {
    it('should build context prompt from schema-based info', () => {
      const info: ExtractedJobInfo = {
        position: '高级工程师',
        company: '某节跳动',
      };
      const prompt = buildJobContextPromptFromSchema(info);
      expect(prompt).toContain('岗位上下文');
      expect(prompt).toContain('高级工程师');
    });
  });
});
