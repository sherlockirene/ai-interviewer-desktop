import { describe, expect, it } from 'vitest';
import {
  PREP_IMPROVED_SESSION_REVIEW,
  PREP_NIGHT_SESSION_REVIEW,
} from '../fixtures/prepReviewFixtures';
import {
  PREP_PRACTICE_ROUNDS,
  prepCardGrowthAfterFixture,
  prepPracticeMontageModel,
  prepPracticeRatedFixture,
} from '../fixtures/prepPracticeFixtures';
import { PREP_STORY_STATES } from '../prepStates';
import { prepJourneyPhase } from '../PrepStoryBaseline';

describe('E03 prep story fixtures', () => {
  it('locks the approved state sequence', () => {
    expect(PREP_STORY_STATES).toEqual([
      'night-review',
      'practice-queue',
      'practice-answering',
      'practice-revealed',
      'practice-rated',
      'practice-montage',
      'overview-updated',
      'improved-review',
      'interview-ready',
      'interview-listening',
      'interview-streaming',
      'interview-answered',
    ]);
  });

  it('night review shows substantiation 70 as the top leverage (gauge 70)', () => {
    const result = PREP_NIGHT_SESSION_REVIEW.result;
    if (!result || !('report' in result)) {
      throw new Error('night review must be ready');
    }
    expect(result.report.aggregate.dimensionAverages.substantiation).toBe(70);
    expect(result.report.statistics.improvementLeverage[0].dimensionId).toBe(
      'substantiation'
    );
    // 全维最低：说服力 70 小于其他四维。
    const averages = result.report.aggregate.dimensionAverages;
    expect(
      Math.min(...Object.values(averages))
    ).toBe(70);
  });

  it('improved review shows substantiation 88 on the dimension button', () => {
    const result = PREP_IMPROVED_SESSION_REVIEW.result;
    if (!result || !('report' in result)) {
      throw new Error('improved review must be ready');
    }
    expect(result.report.aggregate.dimensionAverages.substantiation).toBe(88);
  });

  it('improved review keeps substantiation as the active dimension (gauge 88)', () => {
    const result = PREP_IMPROVED_SESSION_REVIEW.result;
    if (!result || !('report' in result)) {
      throw new Error('improved review must be ready');
    }
    // 维度报告的活动维度 = 改进杠杆首位：必须是说服力，否则画面显示可靠性 86。
    expect(result.report.statistics.improvementLeverage[0].dimensionId).toBe(
      'substantiation'
    );
  });

  it('interview teleprompter/focus renders the full answer (scrollable)', () => {
    // 提词器/聚焦需要完整回答文本才有可滚动内容：作答态映射到 completed 阶段。
    expect(prepJourneyPhase('interview-streaming')).toBe('completed');
  });

  it('interview starts in the pre-STT idle page, not capturing', () => {
    // 鼠标未点「开始实时转写」前，页面必须是设备/待机态（STT 未开始）。
    expect(prepJourneyPhase('interview-ready')).toBe('devices');
  });

  it('locks the seven-session practice story (50 → 80, 7 trend points)', () => {
    expect(PREP_PRACTICE_ROUNDS).toHaveLength(7);
    expect(prepPracticeRatedFixture.attemptCount).toBe(7);
    const scores = PREP_PRACTICE_ROUNDS.map(round => round.score);
    expect(scores).toEqual([50, 55, 60, 65, 70, 75, 80]);
    for (let index = 1; index < scores.length; index += 1) {
      expect(scores[index]).toBeGreaterThan(scores[index - 1]);
    }
    expect(prepCardGrowthAfterFixture.trend).toHaveLength(7);
    expect(
      prepCardGrowthAfterFixture.trend.map(point => point.score)
    ).toEqual([50, 55, 60, 65, 70, 75, 80]);
  });

  it('montage model grows one trend point per practice stage', () => {
    for (let stage = 1; stage <= 7; stage += 1) {
      const model = prepPracticeMontageModel(stage);
      expect(model.trend).toHaveLength(stage);
      expect(model.practice.attemptCount).toBe(stage);
      expect(model.trend.map(point => point.score)).toEqual(
        PREP_PRACTICE_ROUNDS.slice(0, stage).map(round => round.score)
      );
    }
  });
});
