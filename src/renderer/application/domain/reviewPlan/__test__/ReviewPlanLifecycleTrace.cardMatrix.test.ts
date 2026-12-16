// 复习计划卡片矩阵测试：逐计划、逐场景、逐卡核对用户可见字段。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import { createReviewPlanLifecycleTrace } from './reviewPlanLifecycleTrace';

const CREATED_CARD_STAGE_LABEL = '第 1 阶段 · 基线摸底';

const CORE_SCENARIOS = [
  'created',
  'baseline-again',
  'exam-ready',
  'exam-resume',
  'exam-failed',
  'exam-recovered',
  'completed',
  'completed-resume',
] as const;

const isFailedCard = (cardId: string): boolean =>
  cardId === 'Q1' || cardId === 'Q3';

const isAheadBranch = (scenarioKey: string): boolean =>
  scenarioKey === 'baseline-ahead' || scenarioKey === 'baseline-ahead-resume';

const isNewCard = (
  scenarioKey: string,
  cardIndex: number,
  initialNowCount: number
): boolean =>
  scenarioKey === 'created' ||
  (isAheadBranch(scenarioKey) && cardIndex >= initialNowCount);

const expectedRecommendation = (
  scenarioKey: string,
  cardId: string,
  cardIndex: number,
  initialNowCount: number
): '建议今日完成' | '可提前复习' | undefined => {
  if (scenarioKey === 'created') {
    return cardIndex < initialNowCount ? '建议今日完成' : '可提前复习';
  }
  if (scenarioKey === 'baseline-again' && cardId === 'Q1') {
    return '建议今日完成';
  }
  if (isAheadBranch(scenarioKey) && cardIndex >= initialNowCount) {
    return '可提前复习';
  }
  if (scenarioKey === 'exam-failed' && cardId === 'Q1') {
    return '建议今日完成';
  }
  if (scenarioKey === 'exam-failed' && cardId === 'Q3') {
    return '可提前复习';
  }
  return undefined;
};

const expectedScheduleKind = (
  scenarioKey: string,
  cardId: string,
  cardIndex: number,
  initialNowCount: number
): 'new' | 'stage' | 'failed' | 'later' => {
  if (isNewCard(scenarioKey, cardIndex, initialNowCount)) return 'new';
  if (scenarioKey === 'baseline-again' && cardId === 'Q1') return 'stage';
  if (scenarioKey === 'exam-failed' && isFailedCard(cardId)) return 'failed';
  return 'later';
};

const expectedExamResult = (
  scenarioKey: string,
  cardId: string
): string | undefined => {
  if (scenarioKey === 'exam-ready' || scenarioKey === 'exam-resume') {
    return '待考试';
  }
  if (
    scenarioKey === 'exam-failed' ||
    scenarioKey === 'exam-recovered'
  ) {
    return isFailedCard(cardId) ? '考试结果：未通过' : '考试结果：通过';
  }
  if (scenarioKey === 'completed' || scenarioKey === 'completed-resume') {
    return '考试结果：通过';
  }
  return undefined;
};

describe('复习计划真实链路卡片矩阵', () => {
  it.each([
    {
      planId: 'trace-plan',
      prefix: '',
      cardCount: 5,
      initialNowCount: 5,
    },
    {
      planId: 'trace-plan-ahead',
      prefix: 'ahead-',
      cardCount: 15,
      initialNowCount: 8,
    },
  ])(
    '$cardCount 张卡的每个核心场景都显示准确的卡片状态和来源标签',
    ({ planId, prefix, cardCount, initialNowCount }) => {
      const trace = createReviewPlanLifecycleTrace();
      const scenarios = trace.scenarios.filter(
        scenario => scenario.planId === planId
      );
      const cardIds = Array.from(
        { length: cardCount },
        (_, index) => `Q${index + 1}`
      );

      for (const scenarioKey of CORE_SCENARIOS) {
        const scenario = scenarios.find(
          item => item.id === `${prefix}${scenarioKey}`
        );
        expect(scenario).toBeDefined();
        expect(scenario?.cards.map(card => card.id)).toEqual(cardIds);

        for (const [cardIndex, cardId] of cardIds.entries()) {
          const card = scenario?.cards[cardIndex];
          expect(card).toBeDefined();
          if (!card) continue;

          const newCard = isNewCard(scenarioKey, cardIndex, initialNowCount);
          const failedCard =
            scenarioKey === 'exam-failed' && isFailedCard(cardId);
          const reinforcementCard =
            (scenarioKey === 'baseline-again' && cardId === 'Q1') ||
            failedCard;
          const expectedLabels = newCard
            ? ['首次复习']
            : failedCard
              ? ['考试未通过', '阶段补强', '后续排期']
              : reinforcementCard
                ? ['阶段补强', '后续排期']
                : ['后续排期'];
          const expectedRating = newCard
            ? '未练习'
            : scenarioKey === 'baseline-again' && cardId === 'Q1'
              ? '需要重来'
              : '掌握';
          const expectedMemory = newCard ? '新卡' : '巩固中';
          const expectedPracticeMode = reinforcementCard
            ? 'reinforcement'
            : 'scheduled';
          const expectedPracticeModeLabel = reinforcementCard
            ? '阶段补强'
            : '正式复习';

          expect(card).toMatchObject({
            id: cardId,
            stageLabel: CREATED_CARD_STAGE_LABEL,
            priorityLabel: cardIndex < 2 ? '高优先级' : '普通优先级',
            rating: expectedRating,
            memory: expectedMemory,
            queueLabels: expectedLabels,
            queueState: 'pending',
            queueStateLabel: '待复习',
            practiceMode: expectedPracticeMode,
            practiceModeLabel: expectedPracticeModeLabel,
          });

          const recommendation = expectedRecommendation(
            scenarioKey,
            cardId,
            cardIndex,
            initialNowCount
          );
          if (recommendation) {
            expect(card.recommendation).toBe(recommendation);
          } else {
            expect(card).not.toHaveProperty('recommendation');
          }

          const scheduleKind = expectedScheduleKind(
            scenarioKey,
            cardId,
            cardIndex,
            initialNowCount
          );
          const expectedScheduleLabel = {
            new: '当前阶段新卡',
            stage: '阶段任务现在可复习 · 正式排期 8 月 21 日 09:59',
            failed: '考试未通过 · 现在可复习',
            later: '建议复习时间 8 月 23 日 09:59',
          }[scheduleKind];
          expect(card.scheduleLabel).toBe(expectedScheduleLabel);

          const examResult = expectedExamResult(scenarioKey, cardId);
          if (examResult) {
            expect(card.examResultLabel).toBe(examResult);
          } else {
            expect(card).not.toHaveProperty('examResultLabel');
          }
        }
      }
    }
  );
});
