// @vitest-environment node
// Tests for mapping interviewer review results into the shared DisplayModel.

import { beforeEach, describe, expect, it } from 'vitest';

import i18n from 'i18n/index';
import {
  mapInterviewerAssessmentToDisplayModel,
  mapInterviewerAssessmentToInsight,
  mapInterviewerNextQuestionDraftToDisplayModel,
  mapInterviewerSessionReviewToDisplayModel,
} from '../mapInterviewerReviewToDisplayModel';

describe('mapInterviewerReviewToDisplayModel', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN');
  });

  it('maps candidate assessment into shared display sections', () => {
    const model = mapInterviewerAssessmentToDisplayModel({
      correctness: 'partial',
      score: 72,
      summary: '候选人理解基础用途，但边界不足。',
      strengths: ['能说明缓存昂贵计算'],
      weaknesses: ['缺少依赖变化说明'],
      gapAnalysis: '没有说明缓存失效和重新计算条件。',
      followUpAdvice: ['追问依赖数组变化'],
      capabilityScores: [
        {
          name: 'React 基础',
          score: 70,
          evidence: '能描述 useMemo 的基础用途。',
        },
      ],
      riskFlags: ['边界意识不足'],
      suggestedDecision: 'follow_up',
    });

    expect(model.theme).toBe('neutral');
    expect(model.sections.map(section => section.key)).toEqual([
      'summary',
      'assessment',
      'capabilities',
      'nextSteps',
    ]);
    expect(model.sections[0].fields).toEqual([
      {
        key: 'summary',
        label: '单题结论',
        kind: 'text',
        value: '候选人理解基础用途，但边界不足。',
        textVariant: 'subtitle',
      },
    ]);
    expect(model.sections[1].fields).toEqual([
      {
        key: 'correctness',
        label: '回答质量',
        kind: 'chips',
        value: ['partial'],
        colorScheme: 'status',
      },
      {
        key: 'score',
        label: '评分',
        kind: 'chips',
        value: ['72'],
        colorScheme: 'status',
      },
      {
        key: 'suggestedDecision',
        label: 'AI 建议',
        kind: 'chips',
        value: ['follow_up'],
        colorScheme: 'status',
      },
      {
        key: 'strengths',
        label: '优点',
        kind: 'list',
        value: ['能说明缓存昂贵计算'],
        collapsibleThreshold: 3,
      },
      {
        key: 'weaknesses',
        label: '不足',
        kind: 'list',
        value: ['缺少依赖变化说明'],
        collapsibleThreshold: 3,
      },
      {
        key: 'gapAnalysis',
        label: '差距分析',
        kind: 'text',
        value: '没有说明缓存失效和重新计算条件。',
        textVariant: 'body',
      },
    ]);
    expect(model.sections[2].fields).toEqual([
      {
        key: 'capabilityScores',
        label: '能力评分',
        kind: 'list',
        value: ['React 基础：70 / 能描述 useMemo 的基础用途。'],
        collapsibleThreshold: 3,
      },
    ]);
    expect(model.sections[3].fields).toEqual([
      {
        key: 'followUpAdvice',
        label: '建议追问',
        kind: 'list',
        value: ['追问依赖数组变化'],
        collapsibleThreshold: 3,
      },
      {
        key: 'riskFlags',
        label: '风险标记',
        kind: 'list',
        value: ['边界意识不足'],
        collapsibleThreshold: 3,
      },
    ]);
  });

  it('将新版评分 metadata 适配为已验收的五维视觉且不补齐缺失维度', () => {
    const insight = mapInterviewerAssessmentToInsight({
      version: 2,
      status: 'ready',
      updatedAt: 10,
      scoringCompleteness: { completed: 1, expected: 5, ratio: 0.2 },
      insightCompleteness: { completed: 4, expected: 29, ratio: 4 / 29 },
      result: {
        correctness: 'unknown',
        summary: '当前只形成部分评分。',
        strengths: [],
        weaknesses: [],
        gapAnalysis: '',
        followUpAdvice: [],
        capabilityScores: [],
        riskFlags: [],
        suggestedDecision: 'follow_up',
        decisionRationale: '需要继续补齐证据。',
        dimensions: {
          relevance: {
            score: 80,
            evidence: '回答围绕题目核心展开。',
            detail: { positiveObservation: '方向正确。' },
          },
        },
      },
    });

    expect(insight).toMatchObject({
      status: 'ready',
      scoringCompleteness: 20,
      insightCompleteness: 14,
      assessment: {
        summary: '当前只形成部分评分。',
        dimensions: { relevance: { score: 80 } },
      },
    });
    expect(insight?.assessment.dimensions.clarity).toBeUndefined();
    expect(insight?.derived.totalScore).toBeUndefined();
  });

  it('uses i18n labels for interviewer assessment display fields', async () => {
    await i18n.changeLanguage('en');

    const model = mapInterviewerAssessmentToDisplayModel({
      correctness: 'partial',
      score: 72,
      summary: 'Candidate understands the basics.',
      strengths: [],
      weaknesses: [],
      gapAnalysis: '',
      followUpAdvice: [],
      capabilityScores: [],
      riskFlags: [],
      suggestedDecision: 'follow_up',
    });

    expect(model.sections[0]?.title).toBe('Question assessment');
    expect(model.sections[0]?.fields[0]?.label).toBe('Question conclusion');
    expect(model.sections[1]?.fields.map(field => field.label)).toEqual([
      'Answer quality',
      'Score',
      'AI suggestion',
    ]);
  });

  it('keeps an assessment visible without rendering a fabricated score', () => {
    const model = mapInterviewerAssessmentToDisplayModel({
      correctness: 'good',
      score: undefined as never,
      summary: '候选人回答覆盖了主要概念。',
      strengths: ['能说明核心场景'],
      weaknesses: ['缺少工程细节'],
      gapAnalysis: '',
      followUpAdvice: [],
      capabilityScores: [],
      riskFlags: [],
      suggestedDecision: 'follow_up',
    });

    expect(model.sections[1]?.fields.map(field => field.key)).toEqual([
      'correctness',
      'suggestedDecision',
      'strengths',
      'weaknesses',
    ]);
  });

  it('maps next question draft into shared display sections', () => {
    const model = mapInterviewerNextQuestionDraftToDisplayModel({
      status: 'ready',
      sourceCardId: 'card-1',
      questionText: 'useMemo 的依赖数组变化时会发生什么？',
      referenceAnswer: {
        summary: '依赖变化时重新计算。',
        keyPoints: ['依赖比较', '重新计算'],
        explanation: 'React 会比较依赖数组。',
      },
      rationale: '继续考察缓存失效边界。',
      createdAt: 10,
      updatedAt: 10,
    });

    expect(model.sections.map(section => section.key)).toEqual([
      'question',
      'referenceAnswer',
    ]);
    expect(model.sections[0].fields[0]).toMatchObject({
      key: 'questionText',
      label: '建议下一题',
      value: 'useMemo 的依赖数组变化时会发生什么？',
    });
    expect(model.sections[1].fields).toEqual([
      {
        key: 'summary',
        label: '参考答案摘要',
        kind: 'text',
        value: '依赖变化时重新计算。',
        textVariant: 'subtitle',
      },
      {
        key: 'keyPoints',
        label: '参考答案要点',
        kind: 'list',
        value: ['依赖比较', '重新计算'],
        collapsibleThreshold: 3,
      },
      {
        key: 'explanation',
        label: '参考答案说明',
        kind: 'text',
        value: 'React 会比较依赖数组。',
        textVariant: 'body',
      },
    ]);
  });

  it('maps interviewer session review into shared display sections', () => {
    const model = mapInterviewerSessionReviewToDisplayModel({
      overallSummary: '候选人基础可用，但边界意识不足。',
      dimensionSummary: [
        {
          name: 'React 基础',
          score: 72,
          evidence: '能解释 useMemo 用途。',
        },
      ],
      strengths: ['表达清晰'],
      weaknesses: ['边界条件不足'],
      hiringRecommendation: 'mixed',
      hiringRecommendationDetail: '整体表现合格，但需要继续验证工程细节。',
      nextRoundAdvice: ['下一轮重点追问工程实践'],
    });

    expect(model.sections.map(section => section.key)).toEqual([
      'summary',
      'dimensions',
      'assessment',
      'nextRound',
    ]);
    expect(model.sections[0].fields).toEqual([
      {
        key: 'overallSummary',
        label: '总体结论',
        kind: 'text',
        value: '候选人基础可用，但边界意识不足。',
        textVariant: 'subtitle',
      },
      {
        key: 'hiringRecommendation',
        label: '录用建议',
        kind: 'chips',
        value: ['mixed'],
        colorScheme: 'status',
      },
      {
        key: 'hiringRecommendationDetail',
        label: '建议说明',
        kind: 'text',
        value: '整体表现合格，但需要继续验证工程细节。',
        textVariant: 'body',
      },
    ]);
  });
});
