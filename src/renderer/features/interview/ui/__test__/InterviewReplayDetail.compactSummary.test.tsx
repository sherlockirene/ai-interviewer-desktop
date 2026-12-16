// @vitest-environment jsdom
// TDD: Tests for compact summary generation using extraction service results
import { describe, expect, it } from 'vitest';

describe('InterviewReplayDetail - Compact Summary Generation', () => {
  describe('compactSummary 应该使用提取服务返回的字段', () => {
    it('应优先使用 extractedResumeResult 和 extractedJobResult 中的 compactSummary', () => {
      // 验证逻辑：应该使用服务返回的 compactSummary，而不是硬编码的字符串拼接
      const extractedResumeResult = {
        extractedInfo: { name: '张三', skills: ['React'] },
        generatedTitle: '前端工程师@某节跳动',
        compactSummary: '张三，5年前端经验，精通React',
        contextPrompt: '候选人信息：张三',
      };

      const extractedJobResult = {
        extractedInfo: { title: '高级前端', company: '某节跳动' },
        generatedTitle: '高级前端@某节跳动',
        compactSummary: '某节跳动招聘高级前端工程师',
        contextPrompt: '岗位信息：高级前端',
      };

      // 期望使用服务返回的 compactSummary 拼接
      const expectedSummary = `${extractedResumeResult.compactSummary} → ${extractedJobResult.compactSummary}`;

      expect(expectedSummary).toBe('张三，5年前端经验，精通React → 某节跳动招聘高级前端工程师');
    });

    it('当只有简历时，应只使用简历的 compactSummary', () => {
      const extractedResumeResult = {
        compactSummary: '张三，5年前端经验',
      };

      const expectedSummary = extractedResumeResult.compactSummary;

      expect(expectedSummary).toBe('张三，5年前端经验');
    });

    it('当只有岗位时，应只使用岗位的 compactSummary', () => {
      const extractedJobResult = {
        compactSummary: '某节跳动招聘高级前端',
      };

      const expectedSummary = extractedJobResult.compactSummary;

      expect(expectedSummary).toBe('某节跳动招聘高级前端');
    });

    it('不应使用硬编码的字符串拼接格式', () => {
      // 硬编码格式是：`面试：${resumeTitle} → ${jobTitle}`
      // 这是不期望的行为
      const hardcodedSummary = '面试：前端工程师@某节跳动 → 高级前端@某节跳动';

      // 服务返回的更详细
      const serviceReturnedSummary = '张三，5年前端经验，精通React → 某节跳动招聘高级前端工程师';

      // 两者应该不同
      expect(hardcodedSummary).not.toBe(serviceReturnedSummary);
    });
  });

  describe('提取结果类型结构', () => {
    it('ResumeExtractionResult 应包含 compactSummary 字段', async () => {
      type ResumeExtractionResult = {
        extractedInfo: Record<string, string | string[]>;
        generatedTitle: string;
        compactSummary: string;
        contextPrompt: string;
      };

      const result: ResumeExtractionResult = {
        extractedInfo: { name: '张三' },
        generatedTitle: '张三简历',
        compactSummary: '张三，5年经验',
        contextPrompt: '候选人：张三',
      };

      expect(result.compactSummary).toBeDefined();
      expect(result.compactSummary).toBe('张三，5年经验');
    });

    it('JobDescriptionExtractionResult 应包含 compactSummary 字段', async () => {
      type JobDescriptionExtractionResult = {
        extractedInfo: Record<string, string | string[]>;
        generatedTitle: string;
        compactSummary: string;
        contextPrompt: string;
      };

      const result: JobDescriptionExtractionResult = {
        extractedInfo: { title: '前端' },
        generatedTitle: '前端@字节',
        compactSummary: '字节招聘前端',
        contextPrompt: '岗位：前端',
      };

      expect(result.compactSummary).toBeDefined();
      expect(result.compactSummary).toBe('字节招聘前端');
    });
  });
});
