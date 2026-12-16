// E02 复习计划「前/后」对照 fixtures 的一致性测试：断言可观察差异全部由真实
// mapper 从两份领域快照算出，而非手写数字。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import {
  PRACTICE_STT_TRANSCRIPT_STEPS,
  STORY_NOW,
  WORKSPACE_CARD_BASELINE_SCORES,
  WORKSPACE_TARGET_CARD_ID,
  WORKSPACE_TARGET_CARD_TITLE,
  buildPracticeCardCapturingFixture,
  cardGrowthAfterFixture,
  cardGrowthBeforeFixture,
  practiceCardAnsweringFixture,
  practiceCardRevealedFixture,
  reviewPlanOverviewBeforeInput,
  reviewPlanWorkspaceCreationDraftFixture,
  reviewPlanWorkspaceOverviewAfterFixture,
  reviewPlanWorkspaceOverviewBeforeFixture,
} from '../fixtures';

/** 取展示模型中当前可编辑 Attempt 的回答文字。 */
const currentAnswerText = (
  model: typeof practiceCardAnsweringFixture
): string =>
  model.attemptHistory.items.find(item => item.isCurrent)?.answerText ?? '';

/** 今日仍需操作（待办）的队列数。 */
const pendingCount = (
  model: typeof reviewPlanWorkspaceOverviewBeforeFixture
): number => model.queue.filter(item => item.status === 'pending').length;

describe('E02 workspace 前后对照 fixtures', () => {
  it('评级后今日待办队列减一', () => {
    expect(pendingCount(reviewPlanWorkspaceOverviewAfterFixture)).toBe(
      pendingCount(reviewPlanWorkspaceOverviewBeforeFixture) - 1
    );
  });

  it('目标卡从今日待办迁移为「今天已完成」，下次复习排到未来', () => {
    const completed = reviewPlanWorkspaceOverviewAfterFixture.queue.find(
      item => item.status === 'completed_today'
    );
    expect(completed).toBeDefined();
    expect(completed?.scheduleAt).toBeGreaterThan(STORY_NOW);
    // 同一张卡在「复习前」仍是今日待办。
    const pendingBefore = reviewPlanWorkspaceOverviewBeforeFixture.queue.find(
      item => item.cardId === completed?.cardId
    );
    expect(pendingBefore?.status).toBe('pending');
  });

  it('返回总览时目标卡给出本次完成后的下一次复习时间', () => {
    const delta = reviewPlanWorkspaceOverviewAfterFixture.completionDelta;
    expect(delta?.cardTitle).toBe(WORKSPACE_TARGET_CARD_TITLE);
    expect(delta?.nextReviewLabel).toBeDefined();
  });

  it('成长趋势曲线相较复习前多出一个数据点', () => {
    expect(cardGrowthAfterFixture.trend.length).toBe(
      cardGrowthBeforeFixture.trend.length + 1
    );
  });
});

describe('E02 创建计划草稿与计划总览数据对齐', () => {
  it('候选卡片规模模拟一整轮面试（不少于 10 问）', () => {
    expect(
      reviewPlanWorkspaceCreationDraftFixture.candidateCards.length
    ).toBeGreaterThanOrEqual(10);
  });

  it('选中卡片与计划总览内卡片一一对应', () => {
    const planCardIds = reviewPlanOverviewBeforeInput.bundle.cards.map(
      card => card.cardId
    );
    expect(
      [...reviewPlanWorkspaceCreationDraftFixture.selectedCardIds].sort()
    ).toEqual([...planCardIds].sort());
  });

  it('候选卡与计划卡冻结同一份入池基线分', () => {
    for (const card of reviewPlanOverviewBeforeInput.bundle.cards) {
      const candidate =
        reviewPlanWorkspaceCreationDraftFixture.candidateCards.find(
          item => item.cardId === card.cardId
        );
      expect(candidate?.totalScore).toBe(card.baselineScore);
    }
  });
});

describe('E02 复习总览图表数据丰满度', () => {
  it('成长趋势至少 6 个真实评分点，复习后新增 1 点', () => {
    const beforePoints =
      reviewPlanWorkspaceOverviewBeforeFixture.recentGrowth.points;
    expect(beforePoints.length).toBeGreaterThanOrEqual(6);
    expect(
      reviewPlanWorkspaceOverviewAfterFixture.recentGrowth.points.length
    ).toBe(beforePoints.length + 1);
  });

  it('记忆状态分布覆盖全部四种 FSRS 状态', () => {
    const items =
      reviewPlanWorkspaceOverviewBeforeFixture.memoryDistribution.items;
    expect(items.length).toBe(4);
    for (const item of items) {
      expect(item.count).toBeGreaterThan(0);
    }
  });

  it('未来 7 天负载至少 4 天有确定或预测任务', () => {
    const loadedDays = (
      reviewPlanWorkspaceOverviewBeforeFixture.futureLoad?.days ?? []
    ).filter(day => day.estimatedMinutes > 0);
    expect(loadedDays.length).toBeGreaterThanOrEqual(4);
  });

  it('诊断区至少两条结构化诊断', () => {
    expect(
      reviewPlanWorkspaceOverviewBeforeFixture.diagnoses.length
    ).toBeGreaterThanOrEqual(2);
  });

  it('复习后完成对照给出入池基线与正向提升幅度', () => {
    const delta = reviewPlanWorkspaceOverviewAfterFixture.completionDelta;
    expect(delta?.baselineScore).toBeDefined();
    expect(delta?.scoreDelta ?? 0).toBeGreaterThan(0);
  });
});

describe('E02 语音答题 STT 实时转译脚本', () => {
  it('脚本至少 6 步，模拟逐步出现的实时转译', () => {
    expect(PRACTICE_STT_TRANSCRIPT_STEPS.length).toBeGreaterThanOrEqual(6);
  });

  it('每步已确认文字都是最终回答的前缀且不回退', () => {
    const finalAnswer = currentAnswerText(practiceCardAnsweringFixture);
    let previousLength = 0;
    for (const step of PRACTICE_STT_TRANSCRIPT_STEPS) {
      expect(finalAnswer.startsWith(step.answerText)).toBe(true);
      expect(step.answerText.length).toBeGreaterThanOrEqual(previousLength);
      previousLength = step.answerText.length;
    }
  });

  it('转写中的每一步都处于捕获态且带临时草稿', () => {
    for (let index = 0; index < PRACTICE_STT_TRANSCRIPT_STEPS.length; index++) {
      const fixture = buildPracticeCardCapturingFixture(index);
      expect(fixture.speech.captureStatus).toBe('capturing');
      expect(fixture.speech.partialTranscript?.trim()).toBeTruthy();
      expect(currentAnswerText(fixture)).toBe(
        PRACTICE_STT_TRANSCRIPT_STEPS[index]?.answerText
      );
    }
  });

  it('脚本走完后回落到完整回答的作答态', () => {
    const done = buildPracticeCardCapturingFixture(
      PRACTICE_STT_TRANSCRIPT_STEPS.length
    );
    expect(done).toBe(practiceCardAnsweringFixture);
    expect(currentAnswerText(done)).toBe(
      currentAnswerText(practiceCardAnsweringFixture)
    );
  });
});

describe('E02 卡片成长详情数据合理化', () => {
  const historyItems = practiceCardAnsweringFixture.attemptHistory.items.filter(
    item => !item.isCurrent
  );

  it('累积练习次数与已完成历史回答数量一致且不少于 3 次', () => {
    expect(historyItems.length).toBeGreaterThanOrEqual(3);
    expect(practiceCardAnsweringFixture.attemptCount).toBe(historyItems.length);
    expect(practiceCardRevealedFixture.attemptCount).toBe(
      historyItems.length + 1
    );
  });

  it('AI 复盘覆盖标签与累积练习次数一致', () => {
    expect(cardGrowthBeforeFixture.summary.aiCoverageLabel).toBe(
      `${historyItems.length} / ${historyItems.length} 次`
    );
    expect(cardGrowthAfterFixture.summary.aiCoverageLabel).toBe(
      `${historyItems.length + 1} / ${historyItems.length + 1} 次`
    );
  });

  it('成长趋势画出入池基线，前后曲线共享同一基线分', () => {
    const baseline = WORKSPACE_CARD_BASELINE_SCORES[WORKSPACE_TARGET_CARD_ID];
    expect(baseline).toBeDefined();
    expect(cardGrowthBeforeFixture.baselineScore).toBe(baseline);
    expect(cardGrowthAfterFixture.baselineScore).toBe(baseline);
  });

  it('趋势数据点全部来自真实复盘总分且逐次抬升', () => {
    expect(cardGrowthBeforeFixture.trend.length).toBeGreaterThanOrEqual(3);
    const scores = cardGrowthAfterFixture.trend.map(point => point.score);
    expect(scores.length).toBe(cardGrowthBeforeFixture.trend.length + 1);
    for (let index = 0; index < scores.length; index++) {
      const score = scores[index];
      expect(score).toBeDefined();
      if (index > 0) {
        expect(score ?? 0).toBeGreaterThan(scores[index - 1] ?? 0);
      }
    }
  });

  it('当前与历史回答的复盘都具备完整五维评分与诊断', () => {
    for (const item of practiceCardRevealedFixture.attemptHistory.items) {
      const review = item.review;
      expect(review?.status).toBe('ready');
      expect(review?.scoringCompleteness?.ratio).toBe(1);
      expect(review?.insightCompleteness?.ratio).toBe(1);
      expect(review?.overall?.summary).toBeTruthy();
      expect(review?.overall?.fullRewriteExample).toBeTruthy();
      const dimensions = Object.values(review?.dimensions ?? {});
      expect(dimensions.length).toBe(5);
      for (const dimension of dimensions) {
        expect(dimension?.evidence).toBeTruthy();
        expect(dimension?.detail?.strength).toBeTruthy();
        expect(dimension?.detail?.gap).toBeTruthy();
        expect(dimension?.detail?.improvementAction).toBeTruthy();
        expect(dimension?.detail?.rewriteExample).toBeTruthy();
      }
    }
  });

  it('五维评分非均匀分布，维度图表不再是一条平线', () => {
    for (const item of practiceCardRevealedFixture.attemptHistory.items) {
      const dimensionScores = Object.values(item.review?.dimensions ?? {}).map(
        dimension => dimension?.score
      );
      expect(new Set(dimensionScores).size).toBeGreaterThan(1);
    }
  });

  it('历史回答列表的 AI 总分与复盘总分一致', () => {
    for (const item of historyItems) {
      const totalScore = item.review?.scoreProfile?.totalScore;
      expect(totalScore).toBeDefined();
      expect(item.detailRows).toContain(`AI 总分：${totalScore}`);
    }
  });

  it('目标卡历史练习与领域快照同 id 同分同源', () => {
    for (const item of historyItems) {
      const attempt = reviewPlanOverviewBeforeInput.attempts?.find(
        candidate => candidate.id === item.id
      );
      expect(attempt?.cardId).toBe(WORKSPACE_TARGET_CARD_ID);
      expect(attempt?.selfRating).toBe(item.selfRating);
      expect(
        reviewPlanOverviewBeforeInput.reviewsByAttemptId?.[item.id]
          ?.scoreProfile?.totalScore
      ).toBe(item.review?.scoreProfile?.totalScore);
    }
  });
});
