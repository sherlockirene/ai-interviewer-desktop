// 单卡 ready 正式契约 fixture 与展示模型测试。
import { describe, expect, it } from 'vitest';
import {
  buildCandidateCardDisplayModel,
  buildInterviewerCardDisplayModel,
  candidateCardReviewFixtures,
  interviewerCardAssessmentFixtures,
} from '../__storybooks__/singleCardReadyFixtures';

describe('single card ready fixtures', () => {
  it('面试者高中低分 fixture 为每个维度提供完整诊断', () => {
    expect(Object.keys(candidateCardReviewFixtures)).toEqual([
      'high',
      'medium',
      'low',
    ]);

    for (const fixture of Object.values(candidateCardReviewFixtures)) {
      expect(Object.keys(fixture.output.dimensions)).toEqual([
        'relevance',
        'reliability',
        'coverage',
        'substantiation',
        'clarity',
      ]);
      for (const dimension of Object.values(fixture.output.dimensions)) {
        expect(dimension.detail.strength.length).toBeGreaterThan(10);
        expect(dimension.detail.gap.length).toBeGreaterThan(10);
        expect(dimension.detail.improvementAction.length).toBeGreaterThan(10);
        expect(dimension.detail.rewriteExample.length).toBeGreaterThan(20);
      }
      expect(fixture.output.overall.summary.length).toBeGreaterThan(20);
      expect(fixture.output.overall.fullRewriteExample.length).toBeGreaterThan(
        100
      );
      expect(fixture.output.overall.fullRewriteExample).not.toContain('\n');
    }

    expect(candidateCardReviewFixtures.high.derived.totalScore).toBeGreaterThan(
      candidateCardReviewFixtures.medium.derived.totalScore
    );
    expect(candidateCardReviewFixtures.medium.derived.totalScore).toBeGreaterThan(
      candidateCardReviewFixtures.low.derived.totalScore
    );

    const highScores = Object.values(
      candidateCardReviewFixtures.high.output.dimensions
    ).map(item => item.score);
    const lowScores = Object.values(
      candidateCardReviewFixtures.low.output.dimensions
    ).map(item => item.score);
    expect(highScores.some(score => score < 90)).toBe(true);
    expect(highScores.some(score => score >= 90)).toBe(true);
    expect(lowScores.some(score => score <= 59)).toBe(true);
    expect(lowScores.some(score => score >= 60)).toBe(true);
  });

  it('面试官高中低分 fixture 同时提供决策证据与完整下一题', () => {
    for (const fixture of Object.values(interviewerCardAssessmentFixtures)) {
      expect(fixture.output.assessment.competencySignals.length).toBeGreaterThan(
        0
      );
      expect(fixture.output.assessment.decisionRationale.length).toBeGreaterThan(
        15
      );
      for (const dimension of Object.values(
        fixture.output.assessment.dimensions
      )) {
        expect(dimension.detail.positiveObservation.length).toBeGreaterThan(10);
        expect(dimension.detail.concern.length).toBeGreaterThan(10);
        expect(dimension.detail.followUpProbe.length).toBeGreaterThan(10);
        expect(dimension.detail.scoreRationale.length).toBeGreaterThan(10);
      }
      expect(fixture.output.nextQuestion.evaluationFocus.length).toBeGreaterThanOrEqual(
        1
      );
      expect(['basic', 'intermediate', 'advanced']).toContain(
        fixture.output.nextQuestion.difficulty
      );
      expect(fixture.output.nextQuestion.referenceAnswer.keyPoints.length).toBeGreaterThanOrEqual(
        2
      );
    }

    const highScores = Object.values(
      interviewerCardAssessmentFixtures.high.output.assessment.dimensions
    ).map(item => item.score);
    const lowScores = Object.values(
      interviewerCardAssessmentFixtures.low.output.assessment.dimensions
    ).map(item => item.score);
    expect(highScores.some(score => score < 90)).toBe(true);
    expect(highScores.some(score => score >= 90)).toBe(true);
    expect(lowScores.some(score => score <= 59)).toBe(true);
    expect(lowScores.some(score => score >= 60)).toBe(true);
  });

  it('两种单卡展示模型使用 176px 雷达图并呈现不同的结论语义', () => {
    const candidateModel = buildCandidateCardDisplayModel(
      candidateCardReviewFixtures.medium
    );
    const interviewerModel = buildInterviewerCardDisplayModel(
      interviewerCardAssessmentFixtures.medium
    );
    const candidateRadar = candidateModel.sections[0]?.fields.find(
      field => field.kind === 'radar'
    );
    const interviewerRadar = interviewerModel.sections[0]?.fields.find(
      field => field.kind === 'radar'
    );

    expect(candidateRadar).toMatchObject({ kind: 'radar', height: 176 });
    expect(interviewerRadar).toMatchObject({ kind: 'radar', height: 176 });
    expect(JSON.stringify(candidateModel)).toContain('复盘优先级');
    expect(JSON.stringify(interviewerModel)).toContain('决策建议');
  });
});
