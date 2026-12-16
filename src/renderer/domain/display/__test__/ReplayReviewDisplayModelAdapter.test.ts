// @vitest-environment node
// Tests for mapping replay review results into the shared DisplayModel.

import { beforeEach, describe, expect, it } from 'vitest';

import i18n from 'i18n/index';
import {
  mapReplayCardReviewToCandidateInsight,
  mapReplayCardReviewToDisplayModel,
  mapReplaySessionReviewToDisplayModel,
} from '../adapters/mapReplayReviewToDisplayModel';

describe('mapReplayReviewToDisplayModel', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN');
  });

  it('maps v2 candidate review metadata into the approved single-card insight model', () => {
    const insight = mapReplayCardReviewToCandidateInsight({
      version: 2,
      status: 'ready',
      inputCompleteness: 'with_candidate_answer',
      intent: '考察复杂协作中的判断与推进能力',
      expectedCapabilities: ['目标对齐'],
      dimensions: {
        relevance: {
          score: 80,
          evidence: '回答围绕协作冲突展开。',
          detail: {
            strength: '主题明确。',
            gap: '职责不清。',
            improvementAction: '先说明个人职责。',
            rewriteExample: '我负责推动双方对齐目标。',
          },
        },
      },
      overall: {
        summary: '方向正确，但完整证据不足。',
        fullRewriteExample: '我负责推动双方对齐目标，并通过试点验证方案。',
      },
      reviewFocus: '补齐结果证据',
      priority: 'high',
      scoreProfile: {
        rubricVersion: 1,
        dimensions: {
          relevance: { score: 80, evidence: '切题。' },
          reliability: { score: 75, evidence: '合理。' },
          coverage: { score: 65, evidence: '不完整。' },
          substantiation: { score: 55, evidence: '证据少。' },
          clarity: { score: 75, evidence: '清晰。' },
        },
        contributions: {
          relevance: 12,
          reliability: 22.5,
          coverage: 13,
          substantiation: 11,
          clarity: 11.25,
        },
        totalScore: 70,
        scoreBand: 'partial',
      },
      scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
      insightCompleteness: { completed: 10, expected: 31, ratio: 10 / 31 },
    });

    expect(insight).toMatchObject({
      derived: { totalScore: 70, scoreBand: '部分命中' },
      insightCompleteness: 32,
      review: {
        context: {
          expectedCapabilities: ['目标对齐'],
          intent: '考察复杂协作中的判断与推进能力',
          priority: 'high',
          reviewFocus: '补齐结果证据',
        },
        dimensions: {
          relevance: {
            score: 80,
            evidence: '回答围绕协作冲突展开。',
          },
        },
        overall: {
          summary: '方向正确，但完整证据不足。',
        },
      },
      scoringCompleteness: 100,
      status: 'ready',
    });
  });

  it('keeps partial v2 dimensions and omits derived totals instead of filling missing scores', () => {
    const insight = mapReplayCardReviewToCandidateInsight({
      version: 2,
      status: 'stale',
      inputCompleteness: 'with_candidate_answer',
      dimensions: {
        relevance: { score: 70, evidence: '能够回应主题。' },
        clarity: { evidence: '表达基本可跟随。' },
      },
      overall: { summary: '模型只返回了部分字段。' },
      scoringCompleteness: { completed: 1, expected: 5, ratio: 0.2 },
      insightCompleteness: { completed: 1, expected: 31, ratio: 1 / 31 },
    });

    expect(insight?.derived).toBeUndefined();
    expect(insight).toMatchObject({
      insightCompleteness: 3,
      scoringCompleteness: 20,
      status: 'stale',
    });
    expect(insight?.review?.dimensions.clarity?.score).toBeUndefined();
  });

  it('passes global fallback insight without attaching it to a dimension', () => {
    const insight = mapReplayCardReviewToCandidateInsight({
      version: 2,
      status: 'ready',
      inputCompleteness: 'with_candidate_answer',
      dimensions: {
        relevance: { score: 90 },
        reliability: { score: 85 },
        coverage: { score: 75 },
        substantiation: { score: 70 },
        clarity: { score: 90 },
      },
      globalDetail: {
        strength: '缓存策略描述较完整。',
        gap: '缺少底层数据类型分析。',
        improvementAction: '补充数据类型选择依据。',
        rewriteExample: '先说明数据特征，再选择缓存策略。',
      },
      scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
      insightCompleteness: { completed: 4, expected: 31, ratio: 4 / 31 },
    });

    expect(insight?.review.globalDetail).toEqual({
      strength: '缓存策略描述较完整。',
      gap: '缺少底层数据类型分析。',
      improvementAction: '补充数据类型选择依据。',
      rewriteExample: '先说明数据特征，再选择缓存策略。',
    });
    expect(insight?.review.dimensions.relevance?.detail).toBeUndefined();
    expect(insight?.insightCompleteness).toBe(13);
  });

  it('leaves v1 metadata on the existing fallback display path', () => {
    expect(
      mapReplayCardReviewToCandidateInsight({
        version: 1,
        status: 'ready',
        intent: '旧版复盘',
      })
    ).toBeUndefined();
  });

  it('maps card review assessment into shared display sections', () => {
    const model = mapReplayCardReviewToDisplayModel({
      status: 'ready',
      intent: '评估候选人对跨平台项目痛点的理解和解决方案。',
      expectedCapabilities: ['跨平台开发', '测试策略'],
      reviewFocus: '补充系统级差异和解决方案。',
      priority: 'medium',
      candidateAssessment: {
        correctness: 'partial',
        strengths: ['能识别差异适配和海量测试。'],
        weaknesses: ['缺少系统级坑的具体案例。'],
        gapAnalysis: '需要补充平台差异、架构选型和验证策略。',
        improvementAdvice: ['准备跨端适配案例', '量化自动化测试覆盖范围'],
      },
    });

    expect(model.theme).toBe('neutral');
    expect(model.sections.map(section => section.key)).toEqual([
      'review',
      'assessment',
      'nextSteps',
    ]);
    expect(model.sections[0].fields).toEqual([
      {
        key: 'intent',
        label: '考察意图',
        kind: 'text',
        value: '评估候选人对跨平台项目痛点的理解和解决方案。',
        textVariant: 'subtitle',
      },
      {
        key: 'expectedCapabilities',
        label: '期望能力',
        kind: 'chips',
        value: ['跨平台开发', '测试策略'],
        colorScheme: 'skill',
      },
      {
        key: 'reviewFocus',
        label: '复习重点',
        kind: 'text',
        value: '补充系统级差异和解决方案。',
        textVariant: 'body',
      },
      {
        key: 'priority',
        label: '优先级',
        kind: 'chips',
        value: ['medium'],
        colorScheme: 'status',
      },
    ]);
    expect(model.sections[1].fields).toEqual([
      {
        key: 'correctness',
        label: '回答正确性',
        kind: 'chips',
        value: ['partial'],
        colorScheme: 'status',
      },
      {
        key: 'strengths',
        label: '回答优点',
        kind: 'list',
        value: ['能识别差异适配和海量测试。'],
        collapsibleThreshold: 3,
      },
      {
        key: 'weaknesses',
        label: '回答不足',
        kind: 'list',
        value: ['缺少系统级坑的具体案例。'],
        collapsibleThreshold: 3,
      },
      {
        key: 'gapAnalysis',
        label: '差距分析',
        kind: 'text',
        value: '需要补充平台差异、架构选型和验证策略。',
        textVariant: 'body',
      },
    ]);
    expect(model.sections[2].fields).toEqual([
      {
        key: 'improvementAdvice',
        label: '改进建议',
        kind: 'list',
        value: ['准备跨端适配案例', '量化自动化测试覆盖范围'],
        collapsibleThreshold: 3,
      },
    ]);
  });

  it('maps session review into shared display sections', () => {
    const model = mapReplaySessionReviewToDisplayModel({
      overallSummary: '本轮主要暴露跨端架构表达不足。',
      capabilityThemes: ['跨端架构', '测试策略'],
      strengths: ['能识别适配成本'],
      weaknesses: ['缺少系统级案例'],
      priorityCards: [
        {
          cardId: 'card-1',
          reason: '回答缺少平台差异分析',
          reviewFocus: '补齐系统级坑和验证策略',
          priority: 'high',
        },
      ],
      nextStudyPlan: ['整理跨端案例', '准备测试策略表达'],
    });

    expect(model.theme).toBe('neutral');
    expect(model.sections.map(section => section.key)).toEqual([
      'summary',
      'capabilities',
      'assessment',
      'nextSteps',
    ]);
    expect(model.sections[0].fields).toEqual([
      {
        key: 'overallSummary',
        label: '总体结论',
        kind: 'text',
        value: '本轮主要暴露跨端架构表达不足。',
        textVariant: 'subtitle',
      },
    ]);
    expect(model.sections[1].fields).toEqual([
      {
        key: 'capabilityThemes',
        label: '能力主题',
        kind: 'chips',
        value: ['跨端架构', '测试策略'],
        colorScheme: 'skill',
      },
    ]);
    expect(model.sections[2].fields).toEqual([
      {
        key: 'strengths',
        label: '整体亮点',
        kind: 'list',
        value: ['能识别适配成本'],
        collapsibleThreshold: 3,
      },
      {
        key: 'weaknesses',
        label: '整体不足',
        kind: 'list',
        value: ['缺少系统级案例'],
        collapsibleThreshold: 3,
      },
    ]);
    expect(model.sections[3].fields).toEqual([
      {
        key: 'priorityCards',
        label: '优先复习卡片',
        kind: 'list',
        value: ['card-1：回答缺少平台差异分析 / 补齐系统级坑和验证策略 / high'],
        collapsibleThreshold: 3,
      },
      {
        key: 'nextStudyPlan',
        label: '下一步计划',
        kind: 'list',
        value: ['整理跨端案例', '准备测试策略表达'],
        collapsibleThreshold: 3,
      },
    ]);
  });

  it('uses i18n labels for replay review display fields', async () => {
    await i18n.changeLanguage('en');

    const model = mapReplayCardReviewToDisplayModel({
      status: 'ready',
      intent: 'Tests cache boundaries.',
      expectedCapabilities: ['React'],
      reviewFocus: 'Study dependency changes.',
      priority: 'medium',
    });

    expect(model.sections[0]?.title).toBe('Card review');
    expect(model.sections[0]?.fields.map(field => field.label)).toEqual([
      'Intent',
      'Expected capabilities',
      'Review focus',
      'Priority',
    ]);
  });

  it('maps structured session arrays to primitive table fields', () => {
    const model = mapReplaySessionReviewToDisplayModel({
      overallSummary: '复盘完成。',
      capabilityThemes: [
        {
          themeName: '系统架构设计',
          strengths: ['高并发处理'],
          weaknesses: ['方案细节不足'],
        },
      ],
      strengths: [],
      weaknesses: [],
      priorityCards: [],
      nextStudyPlan: [
        { planType: '技术学习', goals: ['学习内存优化'], resources: ['官方文档'] },
      ],
    } as unknown as Parameters<typeof mapReplaySessionReviewToDisplayModel>[0]);

    const capabilityField = model.sections
      .flatMap(section => section.fields)
      .find(field => field.key === 'capabilityThemes');
    const studyPlanField = model.sections
      .flatMap(section => section.fields)
      .find(field => field.key === 'nextStudyPlan');

    expect(capabilityField).toMatchObject({
      kind: 'table',
      value: [
        expect.objectContaining({ themeName: '系统架构设计' }),
      ],
    });
    expect(studyPlanField).toMatchObject({
      kind: 'table',
      value: [expect.objectContaining({ planType: '技术学习' })],
    });
  });
});
