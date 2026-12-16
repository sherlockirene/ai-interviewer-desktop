// 验证两种面试共用的方向规则和不确定性边界。
import { describe, expect, it } from 'vitest';
import { decideQuestionDirection, candidateDirectionEvidence } from '../questionDirectionPolicy';

const evidence = { suggestion: 'follow_up' as const, reason: '重试失败后的可靠性尚未核实', target: '失败后的保障' };

describe('出题方向策略', () => {
  it('没有实际回答时不做决定', () => {
    expect(decideQuestionDirection({ answer: '  ', evidence })).toMatchObject({ status: 'unavailable', reason: 'answer_required' });
  });
  it('评价有可核实的关键点时建议追问', () => {
    expect(decideQuestionDirection({ answer: '我会重试', evidence, consecutiveFollowUps: 0 })).toMatchObject({ status: 'ready', direction: 'follow_up', target: '失败后的保障' });
  });
  it('评价证据充分时建议换题', () => {
    expect(decideQuestionDirection({ answer: '会重试并可靠对账', evidence: { suggestion: 'change_topic', reason: '关键步骤已覆盖' }, consecutiveFollowUps: 0 })).toMatchObject({ status: 'ready', direction: 'change_topic' });
  });
  it('同话题已连续追问两次则换题', () => {
    expect(decideQuestionDirection({ answer: '重试后对账', evidence, consecutiveFollowUps: 2 })).toMatchObject({ status: 'ready', direction: 'change_topic', reason: 'follow_up_limit' });
  });
  it('明确不会时默认换题', () => {
    expect(decideQuestionDirection({ answer: '这题我不会', evidence })).toMatchObject({ status: 'ready', direction: 'change_topic', reason: 'candidate_unsure' });
  });
  it('明确不会且存在岗位关键基础核实目标时只允许引导一次', () => {
    const essential = { ...evidence, essential: true, basicTarget: '缓存的作用' };
    expect(decideQuestionDirection({ answer: '我不会', evidence: essential, consecutiveFollowUps: 0 })).toMatchObject({ status: 'ready', direction: 'follow_up', reason: 'essential_basic_probe', target: '缓存的作用' });
    expect(decideQuestionDirection({ answer: '我不会', evidence: essential, consecutiveFollowUps: 1 })).toMatchObject({ status: 'ready', direction: 'change_topic', reason: 'candidate_unsure' });
  });
  it('评价缺少方向或追问目标时返回不确定', () => {
    expect(decideQuestionDirection({ answer: '会重试', evidence: { suggestion: 'unknown' } })).toMatchObject({ status: 'unavailable', reason: 'insufficient_evidence' });
    expect(decideQuestionDirection({ answer: '会重试', evidence: { suggestion: 'follow_up', reason: '需要核实' } })).toMatchObject({ status: 'unavailable', reason: 'insufficient_evidence' });
  });
});

it('面试官评分的方向与可核实缺口映射为共用证据', async () => {
  const { interviewerDirectionEvidence } = await import('../questionDirectionPolicy');
  expect(interviewerDirectionEvidence({ suggestedDecision: 'follow_up', decisionRationale: '缺少失败保障', followUpAdvice: ['如何保证重试可靠'], summary: '方案未说明失败处理' } as never)).toMatchObject({ suggestion: 'follow_up', reason: '缺少失败保障', target: '如何保证重试可靠' });
});

it('面试者复盘缺少明确证据时不把评分直接变成建议', async () => {
  const { candidateDirectionEvidence } = await import('../questionDirectionPolicy');
  expect(candidateDirectionEvidence({ intent: '缓存', expectedCapabilities: [], reviewFocus: '', candidateAssessment: { correctness: 'unknown', strengths: [], weaknesses: [], gapAnalysis: '', improvementAdvice: [] } })).toMatchObject({ suggestion: 'unknown' });
});

it('面试者复盘有具体缺口时提供可追问证据', async () => {
  const { candidateDirectionEvidence } = await import('../questionDirectionPolicy');
  expect(candidateDirectionEvidence({ intent: '缓存', expectedCapabilities: [], reviewFocus: '', candidateAssessment: { correctness: 'partial', strengths: [], weaknesses: [], gapAnalysis: '未说明如何处理失败', improvementAdvice: [] } })).toMatchObject({ suggestion: 'follow_up', reason: '未说明如何处理失败', target: '未说明如何处理失败' });
});

it('复盘五维诊断中的明确缺口可作为追问目标', () => {
  expect(candidateDirectionEvidence({ intent: '缓存', expectedCapabilities: [], reviewFocus: '', dimensions: { coverage: { score: 60, evidence: '缺少失败保障', detail: { gap: '没有说明重试失败后的保障' } } } })).toMatchObject({ suggestion: 'follow_up', target: '没有说明重试失败后的保障' });
});

it('即使五维高分，没有明确换题依据时仍保持未知', () => {
  const dimension = { score: 95, evidence: '回答完整', detail: { strength: '回答完整' } };
  expect(candidateDirectionEvidence({ intent: '缓存', expectedCapabilities: [], reviewFocus: '', dimensions: { relevance: dimension, reliability: dimension, coverage: dimension, substantiation: dimension, clarity: dimension }, overall: { summary: '关键内容已经回答完整' } })).toMatchObject({ suggestion: 'unknown' });
});
