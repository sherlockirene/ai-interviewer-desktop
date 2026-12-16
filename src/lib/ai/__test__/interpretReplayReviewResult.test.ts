// Tests for replay-review AI result interpreters.

import { describe, expect, it } from 'vitest';

import {
  interpretReplayCardReviewResult,
  interpretReplaySessionReviewResult,
  interpretReplaySessionReviewV2Result,
} from '../resultInterpreters/interpretReplayReviewResult';

describe('interpretReplayReviewResult', () => {
  it('parses card review JSON and preserves unknown correctness', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '考察异步控制',
        expectedCapabilities: ['并发控制'],
        candidateAssessment: {
          correctness: 'unknown',
          strengths: [],
          weaknesses: [],
          gapAnalysis: '',
          improvementAdvice: [],
        },
        reviewFocus: '解释 Promise.all 与串行的取舍',
        priority: 'medium',
      }),
    });

    expect(result.intent).toBe('考察异步控制');
    expect(result.candidateAssessment?.correctness).toBe('unknown');
    expect(result.priority).toBe('medium');
  });

  it('keeps valid card review fields when priority is invalid', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '考察缓存',
        expectedCapabilities: [],
        reviewFocus: '复习缓存失效',
        priority: 'urgent',
      }),
    });

    expect(result).toEqual({
      intent: '考察缓存',
      expectedCapabilities: [],
      reviewFocus: '复习缓存失效',
    });
  });

  it('accepts card review JSON wrapped in markdown fences', () => {
    const result = interpretReplayCardReviewResult({
      rawText:
        '```json\n{"intent":"考察缓存","expectedCapabilities":["React"],"reviewFocus":"缓存边界","priority":"high"}\n```',
    });

    expect(result.intent).toBe('考察缓存');
    expect(result.priority).toBe('high');
  });

  it('normalizes small-model candidateAssessment details into gap analysis', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: 'understanding_technology',
        expectedCapabilities: ['technical_knowledge'],
        reviewFocus: 'candidate understanding',
        priority: 'medium',
        candidateAssessment: {
          correctness: 'correct',
          details: 'The candidate answered the main usage scenarios correctly.',
        },
      }),
    });

    expect(result.candidateAssessment).toMatchObject({
      correctness: 'correct',
      strengths: [],
      weaknesses: [],
      gapAnalysis: 'The candidate answered the main usage scenarios correctly.',
      improvementAdvice: [],
    });
  });

  it('normalizes small-model card string list fields into arrays', () => {
    const result = interpretReplayCardReviewResult({
      rawText: JSON.stringify({
        intent: '评估候选人对跨平台项目痛点的理解和解决方案。',
        expectedCapabilities:
          '了解跨平台开发、技术栈选择、测试策略以及常见问题。',
        reviewFocus:
          '候选人在识别跨平台项目挑战方面的能力，以及提出可行的解决方案。',
        priority: 'medium',
        candidateAssessment: {
          correctness: 'partial',
          strengths:
            '候选人能够指出差异适配性和海量测试是跨平台项目的痛点。',
          weaknesses:
            '对系统级坑的认识不深入，缺乏具体解决方案的详细考虑。',
          gapAnalysis:
            '候选人需要更全面地了解跨平台开发涉及的技术栈和潜在问题。',
          improvementAdvice:
            '1. 结合实际经验分析不同平台差异\n2. 补充技术选型和测试策略',
        },
      }),
    });

    expect(result.expectedCapabilities).toEqual([
      '了解跨平台开发、技术栈选择、测试策略以及常见问题。',
    ]);
    expect(result.candidateAssessment).toMatchObject({
      correctness: 'partial',
      strengths: [
        '候选人能够指出差异适配性和海量测试是跨平台项目的痛点。',
      ],
      weaknesses: [
        '对系统级坑的认识不深入，缺乏具体解决方案的详细考虑。',
      ],
      gapAnalysis:
        '候选人需要更全面地了解跨平台开发涉及的技术栈和潜在问题。',
      improvementAdvice: [
        '结合实际经验分析不同平台差异',
        '补充技术选型和测试策略',
      ],
    });
  });

  it('parses session review JSON', () => {
    const result = interpretReplaySessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '本轮主要考察前端工程能力。',
        capabilityThemes: ['状态管理'],
        strengths: ['表达结构清晰'],
        weaknesses: ['边界条件不足'],
        priorityCards: [
          {
            cardId: 'card-1',
            reason: '回答不完整',
            reviewFocus: '补充边界条件',
            priority: 'high',
          },
        ],
        nextStudyPlan: ['复习 useEffect 清理函数'],
      }),
    });

    expect(result.priorityCards[0]?.cardId).toBe('card-1');
    expect(result.nextStudyPlan).toContain('复习 useEffect 清理函数');
  });

  it('按字段保留整轮 v2 弱模型输出并规范化短证据结构', () => {
    const result = interpretReplaySessionReviewV2Result({
      rawText: JSON.stringify({
        overallSummary: '本轮表达清楚，但量化证据不足。',
        trendExplanation: '后半段结构更完整，只代表本轮变化。',
        stableStrengths: '表达结构清晰',
        recurringGapStatus: 'identified',
        recurringGaps: ['缺少结果指标'],
        dimensionInsights: {
          clarity: {
            summary: '表达清晰度较稳定。',
            representativeEvidence: [
              { evidenceId: 'Q1', evidence: '结论和依据组织清楚。' },
            ],
            recurringGap: '背景偶尔偏长。',
            nextAction: '先说结论再补背景。',
          },
        },
        priorityCardExplanations: [
          { evidenceId: 'Q1', reason: '主要缺口具有较高改进收益。' },
        ],
        studyPhases: [
          {
            order: 1,
            title: '补证据',
            objective: '补齐量化结果。',
            actions: '为关键结论补充指标',
            relatedEvidenceIds: ['Q1'],
            successCriteria: '回答包含可核对结果。',
          },
        ],
      }),
    });

    expect(result).toMatchObject({
      overallSummary: '本轮表达清楚，但量化证据不足。',
      stableStrengths: ['表达结构清晰'],
      recurringGapStatus: 'identified',
      recurringGaps: ['缺少结果指标'],
      dimensionInsights: {
        clarity: {
          representativeEvidence: [{ evidenceId: 'Q1' }],
        },
      },
      priorityCardExplanations: [{ evidenceId: 'Q1' }],
      studyPhases: [
        { order: 1, actions: ['为关键结论补充指标'] },
      ],
    });
    expect(result.dimensionInsights).not.toHaveProperty('relevance');
    expect(
      result.dimensionInsights.clarity?.representativeEvidence
    ).toEqual([{ evidenceId: 'Q1' }]);
  });

  it('normalizes session priority cards with missing reason and review focus', () => {
    const result = interpretReplaySessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '整体需要加强技术深度。',
        capabilityThemes: ['技术理解'],
        strengths: ['回答覆盖主要用途'],
        weaknesses: ['技术细节不足'],
        priorityCards: [
          {
            cardId: 'card-1',
            priority: 'high',
          },
        ],
        nextStudyPlan: ['复习核心原理'],
      }),
    });

    expect(result.priorityCards[0]).toEqual({
      cardId: 'card-1',
      reason: '',
      reviewFocus: '',
      priority: 'high',
    });
  });

  it('normalizes small-model session string fields into list fields', () => {
    const result = interpretReplaySessionReviewResult({
      rawText: JSON.stringify({
        overallSummary: '整体回答完整，但需要补足项目量化表达。',
        capabilityThemes: ['技术理解', '项目表达'],
        strengths: '能够覆盖主要技术用途，表达比较清楚。',
        weaknesses: '项目经验缺少量化成果，技术细节展开不足。',
        priorityCards: [
          {
            cardId: 'card-1',
            reason: '需要补充量化项目结果。',
            reviewFocus: '补齐项目背景、动作和结果。',
            priority: 'medium',
          },
        ],
        nextStudyPlan: '1. 复习核心原理\n2. 准备项目量化案例',
      }),
    });

    expect(result.strengths).toEqual([
      '能够覆盖主要技术用途，表达比较清楚。',
    ]);
    expect(result.weaknesses).toEqual([
      '项目经验缺少量化成果，技术细节展开不足。',
    ]);
    expect(result.nextStudyPlan).toEqual([
      '复习核心原理',
      '准备项目量化案例',
    ]);
  });
});
