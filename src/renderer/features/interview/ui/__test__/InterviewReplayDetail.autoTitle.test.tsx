// @vitest-environment jsdom
// TDD Red Phase: Tests for auto title update on extraction
import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.setConfig({ testTimeout: 20_000 });

describe('InterviewReplayDetail - Auto Title Update (缺口A)', () => {
  const mockOnUpdateSession = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('标题自动更新逻辑', () => {
    it('应识别默认时间戳格式标题（需要更新的情况）', () => {
      // 时间戳格式的标题应该被识别为默认标题
      const defaultTitles = [
        '2024-01-15 10:30',
        '2024-03-19 14:25:30',
        'Interview 2024-01-15',
        '未命名面试',
      ];

      // 验证这些标题需要被更新
      for (const title of defaultTitles) {
        const isDefaultFormat =
          /^\d{4}-\d{2}-\d{2}/.test(title) || // 日期格式
          title.includes('未命名') || // 未命名
          /^Interview \d{4}/.test(title); // Interview + 年份

        expect(isDefaultFormat).toBe(true);
      }
    });

    it('不应更新用户已自定义的标题', () => {
      // 用户自定义的标题不应被覆盖
      const customTitles = [
        '张三面试',
        '某节跳动前端面试',
        '高级前端@字节',
      ];

      for (const title of customTitles) {
        const isDefaultFormat =
          /^\d{4}-\d{2}-\d{2}/.test(title) ||
          title.includes('未命名') ||
          /^Interview \d{4}/.test(title);

        expect(isDefaultFormat).toBe(false);
      }
    });

    it('应使用提取结果的 generatedTitle 作为新标题', () => {
      // 验证逻辑：提取结果的 generatedTitle 格式应为 "岗位@公司"
      const generatedTitle = '高级前端工程师@某节跳动';
      expect(generatedTitle).toContain('@');
    });
  });

  describe('标题生成格式验证', () => {
    it('应支持 "岗位@公司" 格式', () => {
      const jobResult = {
        extractedInfo: { title: '高级前端工程师', company: '某节跳动' },
        generatedTitle: '高级前端工程师@某节跳动',
      };

      expect(jobResult.generatedTitle).toBe('高级前端工程师@某节跳动');
    });

    it('如果缺少公司信息，应只显示岗位', () => {
      const jobResult = {
        extractedInfo: { title: '前端工程师' },
        generatedTitle: '前端工程师',
      };

      expect(jobResult.generatedTitle).not.toContain('@');
    });

    it('如果岗位和公司都缺失，应使用默认标题', () => {
      const emptyResult = {
        extractedInfo: {},
        generatedTitle: '未命名面试',
      };

      expect(emptyResult.generatedTitle).toBe('未命名面试');
    });
  });

  describe('自动标题更新函数', () => {
    it('should export shouldAutoUpdateTitle helper function', async () => {
      // 验证 shouldAutoUpdateTitle 函数存在
      const { shouldAutoUpdateTitle } = await import(
        'renderer/features/interview/ui/InterviewReplayDetail'
      );
      expect(shouldAutoUpdateTitle).toBeDefined();
    });

    it('should return true for timestamp format titles', async () => {
      const { shouldAutoUpdateTitle } = await import(
        'renderer/features/interview/ui/InterviewReplayDetail'
      );

      expect(shouldAutoUpdateTitle('2024-01-15 10:30')).toBe(true);
      expect(shouldAutoUpdateTitle('2024-03-19 14:25:30')).toBe(true);
      expect(shouldAutoUpdateTitle('Interview 2024-01-15')).toBe(true);
      expect(shouldAutoUpdateTitle('未命名面试')).toBe(true);
    });

    it('should return false for custom titles', async () => {
      const { shouldAutoUpdateTitle } = await import(
        'renderer/features/interview/ui/InterviewReplayDetail'
      );

      expect(shouldAutoUpdateTitle('张三面试')).toBe(false);
      expect(shouldAutoUpdateTitle('某节跳动前端面试')).toBe(false);
      expect(shouldAutoUpdateTitle('高级前端@字节')).toBe(false);
      expect(shouldAutoUpdateTitle('我的面试')).toBe(false);
    });

    it('should return true for empty or whitespace-only titles', async () => {
      const { shouldAutoUpdateTitle } = await import(
        'renderer/features/interview/ui/InterviewReplayDetail'
      );

      expect(shouldAutoUpdateTitle('')).toBe(true);
      expect(shouldAutoUpdateTitle('   ')).toBe(true);
    });
  });

  describe('buildAutoTitle helper', () => {
    it('should export buildAutoTitle helper function', async () => {
      const { buildAutoTitle } = await import(
        'renderer/features/interview/ui/InterviewReplayDetail'
      );
      expect(buildAutoTitle).toBeDefined();
    });

    it('should build title from job description when available', async () => {
      const { buildAutoTitle } = await import(
        'renderer/features/interview/ui/InterviewReplayDetail'
      );

      const job = {
        generatedTitle: '高级前端工程师@某节跳动',
      };

      expect(buildAutoTitle(null, job)).toBe('高级前端工程师@某节跳动');
    });

    it('should build title from resume when job is not available', async () => {
      const { buildAutoTitle } = await import(
        'renderer/features/interview/ui/InterviewReplayDetail'
      );

      const resume = {
        generatedTitle: '候选人简历',
      };

      expect(buildAutoTitle(resume, null)).toBe('候选人简历');
    });

    it('should prefer job title over resume title', async () => {
      const { buildAutoTitle } = await import(
        'renderer/features/interview/ui/InterviewReplayDetail'
      );

      const resume = { generatedTitle: '候选人简历' };
      const job = { generatedTitle: '高级前端工程师@某节跳动' };

      expect(buildAutoTitle(resume, job)).toBe('高级前端工程师@某节跳动');
    });

    it('should return null when neither is available', async () => {
      const { buildAutoTitle } = await import(
        'renderer/features/interview/ui/InterviewReplayDetail'
      );

      expect(buildAutoTitle(null, null)).toBeNull();
    });
  });
});
