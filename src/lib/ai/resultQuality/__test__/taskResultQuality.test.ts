// 结果质量纯函数的契约测试。

import { describe, expect, it } from 'vitest';

import {
  evaluateTaskResultQuality,
  sanitizeMeaningfulContent,
  type TaskResultQualityPolicy,
} from '../taskResultQuality';
import {
  INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1,
  INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1,
} from '../interviewContextQualityPolicies';

const TEST_POLICY: TaskResultQualityPolicy = {
  version: 'test-v1',
  groups: [
    {
      id: 'identity',
      label: '身份信息',
      weight: 60,
      requirements: [
        { id: 'name', paths: ['name'] },
        { id: 'role', paths: ['role', 'experiences[].role'] },
      ],
    },
    {
      id: 'skills',
      label: '技能信息',
      weight: 40,
      requirements: [{ id: 'skills', paths: ['skills[]'] }],
    },
  ],
};

describe('sanitizeMeaningfulContent', () => {
  it('递归删除空内容并保留零值与布尔值', () => {
    const result = sanitizeMeaningfulContent({
      name: ' 张三 ',
      emptyText: '   ',
      score: 0,
      available: false,
      experiences: [
        { company: '', role: '前端工程师' },
        { company: '  ', role: '  ' },
      ],
      emptyObject: { nested: '' },
      emptyArray: [null, undefined, ''],
      invalidNumber: Number.NaN,
    });

    expect(result.value).toEqual({
      name: '张三',
      score: 0,
      available: false,
      experiences: [{ role: '前端工程师' }],
    });
    expect(result.acceptedPaths).toEqual(
      expect.arrayContaining([
        'name',
        'score',
        'available',
        'experiences[0].role',
      ])
    );
    expect(result.rejectedPaths).toEqual(
      expect.arrayContaining([
        { path: 'emptyText', reason: 'empty_string' },
        { path: 'experiences[1]', reason: 'empty_object' },
        { path: 'emptyObject', reason: 'empty_object' },
        { path: 'emptyArray', reason: 'empty_array' },
        { path: 'invalidNumber', reason: 'non_finite_number' },
      ])
    );
  });

  it('允许任务规则删除明确的占位文案', () => {
    const result = sanitizeMeaningfulContent(
      { summary: '暂无简介', position: '后端工程师' },
      {
        isPlaceholder: value => value === '暂无简介',
      }
    );

    expect(result.value).toEqual({ position: '后端工程师' });
    expect(result.rejectedPaths).toContainEqual({
      path: 'summary',
      reason: 'placeholder',
    });
  });

  it('保留有效数组项的重复内容', () => {
    const result = sanitizeMeaningfulContent({
      workExperience: [
        { company: '甲公司', position: '工程师' },
        { company: '甲公司', position: '工程师' },
      ],
    });

    expect(result.value).toEqual({
      workExperience: [
        { company: '甲公司', position: '工程师' },
        { company: '甲公司', position: '工程师' },
      ],
    });
    expect(result.acceptedPaths).toEqual([
      'workExperience[0].company',
      'workExperience[0].position',
      'workExperience[1].company',
      'workExperience[1].position',
    ]);
  });
});

describe('evaluateTaskResultQuality', () => {
  it('按稳定分组权重计算核心完整度', () => {
    const quality = evaluateTaskResultQuality({
      data: {
        name: '张三',
        experiences: [{ role: '前端工程师' }],
      },
      policy: TEST_POLICY,
    });

    expect(quality).toMatchObject({
      contractVersion: 'test-v1',
      state: 'partial',
      corePercentage: 60,
      groups: [
        { id: 'identity', percentage: 100 },
        { id: 'skills', percentage: 0 },
      ],
    });
  });

  it('扩展字段可构成部分成功但不提高核心完整度', () => {
    const quality = evaluateTaskResultQuality({
      data: { experimentalInsight: '沟通清晰' },
      policy: TEST_POLICY,
    });

    expect(quality.state).toBe('partial');
    expect(quality.corePercentage).toBe(0);
    expect(quality.extensionPaths).toEqual(['experimentalInsight']);
  });

  it('只有有效展示摘要时返回核心零分的部分成功', () => {
    const quality = evaluateTaskResultQuality({
      data: {},
      additionalDisplayContent: ['候选人具有平台工程经验'],
      policy: TEST_POLICY,
    });

    expect(quality).toMatchObject({
      state: 'partial',
      corePercentage: 0,
    });
  });

  it('没有任何可见有效内容时返回空结果', () => {
    const quality = evaluateTaskResultQuality({
      data: {},
      additionalDisplayContent: ['', null],
      policy: TEST_POLICY,
    });

    expect(quality.state).toBe('empty');
    expect(quality.corePercentage).toBe(0);
  });

  it('所有核心要求满足时返回完整结果', () => {
    const quality = evaluateTaskResultQuality({
      data: {
        name: '张三',
        role: '前端工程师',
        skills: ['React'],
      },
      policy: TEST_POLICY,
    });

    expect(quality.state).toBe('complete');
    expect(quality.corePercentage).toBe(100);
    expect(quality.extensionPaths).toEqual([]);
  });

  it('嵌套新增字段不会满足简历核心经历要求', () => {
    const quality = evaluateTaskResultQuality({
      data: {
        workExperience: [{ futureField: '新字段' }],
      },
      policy: INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1,
    });

    expect(quality).toMatchObject({
      state: 'partial',
      corePercentage: 0,
      extensionPaths: ['workExperience[0].futureField'],
    });
  });

  it('嵌套新增字段不会满足岗位核心要求', () => {
    const quality = evaluateTaskResultQuality({
      data: {
        hardRequirements: [{ futureField: '新字段' }],
      },
      policy: INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1,
    });

    expect(quality).toMatchObject({
      state: 'partial',
      corePercentage: 0,
      extensionPaths: ['hardRequirements[0].futureField'],
    });
  });

  it('已知简历经历对象字段仍然满足核心经历要求', () => {
    const quality = evaluateTaskResultQuality({
      data: {
        workExperience: [{ company: '甲公司' }],
      },
      policy: INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1,
    });

    expect(quality.groups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'experience',
          percentage: 50,
          satisfiedRequirementIds: ['experience_subject'],
        }),
      ])
    );
    expect(quality.corePercentage).toBe(15);
  });

  it('稳定字段下的嵌套新增字段不会满足核心经历要求', () => {
    const quality = evaluateTaskResultQuality({
      data: {
        workExperience: [{ company: { futureField: '新字段' } }],
      },
      policy: INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1,
    });

    expect(quality).toMatchObject({
      state: 'partial',
      corePercentage: 0,
      extensionPaths: ['workExperience[0].company.futureField'],
    });
  });
});

describe('interview context quality policies', () => {
  it('固定简历和岗位 V1 的版本与总权重', () => {
    expect(INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1.version).toBe(
      'resume-context-quality-v1'
    );
    expect(INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1.version).toBe(
      'job-context-quality-v1'
    );
    expect(
      INTERVIEW_CONTEXT_RESUME_QUALITY_POLICY_V1.groups.reduce(
        (sum, group) => sum + group.weight,
        0
      )
    ).toBe(100);
    expect(
      INTERVIEW_CONTEXT_JOB_QUALITY_POLICY_V1.groups.reduce(
        (sum, group) => sum + group.weight,
        0
      )
    ).toBe(100);
  });
});
