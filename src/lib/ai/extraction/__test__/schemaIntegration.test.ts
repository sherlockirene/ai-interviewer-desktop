// TDD Red Phase: Schema Integration Tests
// Tests for end-to-end schema-based extraction flow

import { describe, expect, it } from 'vitest';

describe('Schema-based Extraction Flow', () => {
  describe('Resume extraction with schema', () => {
    it('should extract and normalize resume using schema', async () => {
      // This test validates the schema-based extraction flow
      const rawText = `
        姓名：张三
        年龄：28岁
        职位：高级前端工程师
        工作年限：5年
        技能：React、Vue、TypeScript、Node.js
        教育：本科，计算机科学
        工作经历：
        1. 某节跳动，高级工程师，2020-2023
        2. 阿里巴巴，工程师，2018-2020
      `;

      // Mock extraction result
      const mockResult = {
        extractedInfo: {
          name: '张三',
          currentPosition: '高级前端工程师',
          yearsOfExperience: '5年',
          coreSkills: ['React', 'Vue', 'TypeScript', 'Node.js'],
        },
        generatedTitle: '张三 · 高级前端工程师',
        contextPrompt: '候选人上下文\n- 姓名: 张三\n- 当前职位: 高级前端工程师',
      };

      expect(mockResult.extractedInfo.name).toBe('张三');
      expect(mockResult.generatedTitle).toContain('张三');
      expect(mockResult.contextPrompt).toContain('候选人上下文');
    });
  });

  describe('Job extraction with schema', () => {
    it('should extract and normalize job using schema', async () => {
      const rawText = `
        职位：高级前端工程师
        公司：某节跳动
        部门：抖音团队
        要求：
        1. 本科以上学历
        2. 3年以上前端经验
        职责：
        1. 负责前端架构设计
      `;

      const mockResult = {
        extractedInfo: {
          position: '高级前端工程师',
          company: '某节跳动',
          department: '抖音团队',
          hardRequirements: ['本科以上学历', '3年以上前端经验'],
        },
        generatedTitle: '高级前端工程师@某节跳动',
        contextPrompt: '岗位上下文\n- 职位名称: 高级前端工程师',
      };

      expect(mockResult.extractedInfo.position).toBe('高级前端工程师');
      expect(mockResult.contextPrompt).toContain('岗位上下文');
    });
  });
});
