// @vitest-environment jsdom
// TDD Red tests for display mode selector

import { describe, expect, it } from 'vitest';
import {
  getDisplayMode,
} from '../structuredInfoSchemaHelpers';

describe('Display Mode Selection', () => {
  describe('field type rules (whitelist)', () => {
    it('returns "chips" for skill-related fields', () => {
      expect(getDisplayMode('skills', ['React', 'TypeScript'])).toBe('chips');
      expect(getDisplayMode('strengths', ['沟通能力强'])).toBe('chips');
      expect(getDisplayMode('niceToHave', ['英语流利'])).toBe('chips');
    });

    it('returns "list" for experience-related fields', () => {
      expect(getDisplayMode('projects', ['项目A', '项目B'])).toBe('list');
      expect(getDisplayMode('workExperience', ['公司A', '公司B'])).toBe('list');
    });

    it('returns "collapsible" for long-list fields', () => {
      expect(getDisplayMode('responsibilities', ['职责A', '职责B'])).toBe('collapsible');
      expect(getDisplayMode('requirements', ['要求A', '要求B'])).toBe('collapsible');
    });
  });

  describe('adaptive mode (content length based)', () => {
    it('returns "chips" when average item length < 15', () => {
      const values = ['React', 'Vue', 'Go'];
      expect(getDisplayMode('unknownField', values)).toBe('chips');
    });

    it('returns "list" when average item length between 15-50', () => {
      const values = ['5年前端开发经验', '负责电商平台重构'];
      expect(getDisplayMode('unknownField', values)).toBe('list');
    });

    it('returns "collapsible" when average item length >= 50', () => {
      const values = [
        '负责电商平台后端重构，将单体应用拆分为微服务架构，使用 Go 语言开发',
        '设计并实现实时数据处理系统，基于 Apache Flink 处理日均 10 亿条日志',
      ];
      expect(getDisplayMode('unknownField', values)).toBe('collapsible');
    });

    it('returns "paragraph" for single text value', () => {
      expect(getDisplayMode('description', '这是一段长文本描述')).toBe('paragraph');
    });
  });

  describe('edge cases', () => {
    it('returns "chips" for empty array (default)', () => {
      expect(getDisplayMode('unknownField', [])).toBe('chips');
    });

    it('handles special characters in field name', () => {
      expect(getDisplayMode('core_skills', ['A', 'B'])).toBe('chips');
      expect(getDisplayMode('project-list', ['A', 'B'])).toBe('list');
    });
  });
});
