// @vitest-environment node
// Tests for mapping answer and extracted info into the shared DisplayModel.

import { describe, expect, it } from 'vitest';
import i18next from 'i18next';
import type { AiAnswer } from '../../ai/contracts';
import { mapAiAnswerToDisplayModel } from '../adapters/mapAiAnswerToDisplayModel';
import { mapExtractedInfoToDisplayModel } from '../adapters/mapExtractedInfoToDisplayModel';
import { jobDisplayConfig } from '../../../features/interview/ui/structuredDisplay/config/jobDisplayConfig';
import { resumeDisplayConfig } from '../../../features/interview/ui/structuredDisplay/config/resumeDisplayConfig';

describe('DisplayModel adapters', () => {
  describe('mapExtractedInfoToDisplayModel', () => {
    it('groups fields by schema order and keeps field presentation metadata', () => {
      const model = mapExtractedInfoToDisplayModel({
        data: {
          name: '张三',
          coreSkills: ['React', 'TypeScript'],
          workExperience: ['公司 A', '公司 B'],
          customField: '自定义值',
        },
        config: resumeDisplayConfig,
      });

      expect(model.theme).toBe('emerald');
      expect(model.sections.map(section => section.key)).toEqual([
        'core',
        'workExperience',
        'other',
      ]);

      expect(model.sections[0]).toMatchObject({
        key: 'core',
        title: '核心信息',
      });
      expect(model.sections[0].fields).toEqual([
        {
          key: 'name',
          label: '姓名',
          kind: 'text',
          value: '张三',
          textVariant: 'subtitle',
        },
        {
          key: 'coreSkills',
          label: '核心技能',
          kind: 'chips',
          value: ['React', 'TypeScript'],
          colorScheme: 'skill',
        },
      ]);

      expect(model.sections[1].fields).toEqual([
        {
          key: 'workExperience',
          label: '工作经历',
          kind: 'list',
          value: ['公司 A', '公司 B'],
          collapsibleThreshold: 3,
        },
      ]);

      expect(model.sections[2].fields).toEqual([
        {
          key: 'customField',
          label: 'customField',
          kind: 'text',
          value: '自定义值',
          textVariant: 'body',
        },
      ]);
    });

    it('maps nested objects and dated object arrays into table and timeline fields', () => {
      const model = mapExtractedInfoToDisplayModel({
        data: {
          interviewFlow: {
            rounds: 3,
            owner: '招聘经理',
          },
          milestones: [
            {
              companyName: '示例公司',
              role: '前端工程师',
              period: '2020-2022',
              achievements: ['搭建组件库'],
            },
          ],
        },
        config: jobDisplayConfig,
      });

      expect(model.sections.map(section => section.key)).toEqual(['other']);
      expect(model.sections[0].fields).toEqual([
        {
          key: 'interviewFlow',
          label: 'interviewFlow',
          kind: 'table',
          value: [
            {
              rounds: 3,
              owner: '招聘经理',
            },
          ],
          columns: [
            { key: 'rounds', header: 'rounds' },
            { key: 'owner', header: 'owner' },
          ],
        },
        {
          key: 'milestones',
          label: 'milestones',
          kind: 'timeline',
          value: [
            {
              companyName: '示例公司',
              role: '前端工程师',
              period: '2020-2022',
              achievements: ['搭建组件库'],
            },
          ],
          format: {
            title: 'companyName',
            subtitle: 'role',
            period: 'period',
            description: 'achievements',
          },
        },
      ]);
    });

    it('drops empty values and empty sections', () => {
      const model = mapExtractedInfoToDisplayModel({
        data: {
          position: '前端工程师',
          requiredSkills: [],
          location: '  ',
        },
        config: jobDisplayConfig,
      });

      expect(model.sections).toEqual([
        {
          key: 'core',
          title: '核心信息',
          fields: [
            {
              key: 'position',
              label: '职位名称',
              kind: 'text',
              value: '前端工程师',
              textVariant: 'subtitle',
            },
          ],
        },
      ]);
    });

    it('unwraps redundant extractedInfo wrappers before mapping fields', () => {
      const model = mapExtractedInfoToDisplayModel({
        data: {
          extractedInfo: {
            extractedInfo: {
              name: '张三',
              currentPosition: '前端工程师',
            },
          },
        },
        config: resumeDisplayConfig,
      });

      expect(model.sections.map(section => section.key)).toEqual(['core']);
      expect(model.sections[0].fields).toEqual([
        {
          key: 'name',
          label: '姓名',
          kind: 'text',
          value: '张三',
          textVariant: 'subtitle',
        },
        {
          key: 'currentPosition',
          label: '当前职位',
          kind: 'text',
          value: '前端工程师',
          textVariant: 'subtitle',
        },
      ]);
    });

    it('maps complex nested objects into list fields instead of wide tables', () => {
      const model = mapExtractedInfoToDisplayModel({
        data: {
          profile: {
            basic: {
              name: '张三',
              city: '北京',
            },
            years: 6,
            skills: ['React', 'TypeScript'],
          },
        },
        config: resumeDisplayConfig,
      });

      expect(model.sections.map(section => section.key)).toEqual(['other']);
      expect(model.sections[0].fields).toEqual([
        {
          key: 'profile',
          label: 'profile',
          kind: 'list',
          value: [
            'basic.name: 张三',
            'basic.city: 北京',
            'years: 6',
            'skills: React, TypeScript',
          ],
          collapsibleThreshold: 3,
        },
      ]);
    });

    it('keeps education major visible when timeline uses degree as subtitle', () => {
      const model = mapExtractedInfoToDisplayModel({
        data: {
          education: [
            {
              school: '北京大学',
              degree: '硕士',
              major: '英语专业',
              graduationYear: '2015',
            },
          ],
        },
        config: resumeDisplayConfig,
      });

      const educationSection = model.sections.find(section => section.key === 'education');
      expect(educationSection).toBeTruthy();
      expect(educationSection?.fields).toHaveLength(1);
      expect(educationSection?.fields[0]).toEqual({
        key: 'education',
        label: '教育经历',
        kind: 'timeline',
        value: [
          {
            school: '北京大学',
            degree: '硕士',
            major: '英语专业',
            graduationYear: '2015',
          },
        ],
        format: {
          title: 'school',
          subtitle: 'degree',
          period: 'graduationYear',
          description: 'major',
        },
      });
    });
  });

  describe('mapAiAnswerToDisplayModel', () => {
    it('maps answer content into display sections and preserves metadata tables', () => {
      const answer: AiAnswer = {
        summary: '先给结论，再补风险和取舍。',
        keyPoints: ['先回答结论', '说明边界条件'],
        explanation: '按 STAR 结构展开即可。',
        reasoning: '这类问题更看重决策依据。',
        provider: {
          id: 'gpt-5.1',
          displayName: 'GPT-5.1',
        },
        usage: {
          unit: 'token',
          inputQuantity: 180,
          outputQuantity: 240,
        },
        performance: {
          totalDurationMs: 1800,
          firstTokenLatencyMs: 320,
          streamDeltaCount: 12,
          streamFallbackOccurred: false,
        },
      };

      const model = mapAiAnswerToDisplayModel(answer);

      expect(model.theme).toBe('neutral');
      expect(model.sections.map(section => section.key)).toEqual([
        'summary',
        'keyPoints',
        'explanation',
        'reasoning',
        'metadata',
      ]);

      const summaryField = model.sections[0].fields[0];
      expect(summaryField).toEqual(
        expect.objectContaining({
          key: 'summary',
          kind: 'text',
          textVariant: 'subtitle',
          value: '先给结论，再补风险和取舍。',
        })
      );

      expect(model.sections[1].fields).toEqual([
        expect.objectContaining({
          key: 'keyPoints',
          kind: 'list',
          value: ['先回答结论', '说明边界条件'],
          collapsibleThreshold: 3,
        }),
      ]);

      const metadataFields = model.sections[4].fields;
      expect(metadataFields[0]).toEqual(
        expect.objectContaining({
          key: 'provider',
          kind: 'text',
          textVariant: 'body',
          value: 'GPT-5.1',
        })
      );
      expect(metadataFields[1]).toEqual(
        expect.objectContaining({
          key: 'usage',
          kind: 'table',
          value: [
            {
              input: 180,
              output: 240,
              unit: 'token',
            },
          ],
        })
      );
      expect(metadataFields[2]).toEqual(
        expect.objectContaining({
          key: 'performance',
          kind: 'table',
          value: [
            {
              totalDurationMs: 1800,
              firstTokenLatencyMs: 320,
              streamDeltaCount: 12,
              streamFallbackOccurred: false,
            },
          ],
        })
      );
    });

    it('omits empty answer sections', () => {
      const model = mapAiAnswerToDisplayModel({
        summary: '只返回摘要',
        keyPoints: [],
        explanation: '',
      });

      expect(model.sections).toHaveLength(1);
      expect(model.sections[0]).toEqual(
        expect.objectContaining({
          key: 'summary',
          fields: [
            expect.objectContaining({
              key: 'summary',
              kind: 'text',
              value: '只返回摘要',
              textVariant: 'subtitle',
            }),
          ],
        })
      );
    });
    it('includes model name in metadata when present', () => {
      const answer: AiAnswer = {
        summary: 'Test',
        keyPoints: [],
        explanation: '',
        model: 'qwen-flash',
        provider: {
          id: 'aliyun',
          displayName: '阿里云 DashScope',
        },
      };

      const model = mapAiAnswerToDisplayModel(answer);

      const metadataSection = model.sections.find(s => s.key === 'metadata');
      expect(metadataSection).toBeTruthy();
      const modelField = metadataSection?.fields.find(f => f.key === 'modelName');
      expect(modelField).toEqual({
        key: 'modelName',
        label: i18next.t('display.modelNameLabel', { ns: 'interview', defaultValue: '模型' }),
        kind: 'text',
        value: 'qwen-flash',
        textVariant: 'body',
      });
    });

    it('omits model name in metadata when not present', () => {
      const answer: AiAnswer = {
        summary: 'Test',
        keyPoints: [],
        explanation: '',
        provider: {
          id: 'aliyun',
          displayName: '阿里云 DashScope',
        },
      };

      const model = mapAiAnswerToDisplayModel(answer);

      const metadataSection = model.sections.find(s => s.key === 'metadata');
      expect(metadataSection).toBeTruthy();
      expect(metadataSection?.fields.some(f => f.key === 'modelName')).toBe(false);
    });
  });
});
