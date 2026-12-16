// 复习计划诊断展示映射的聚合语义回归测试。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import i18n from 'i18n';
import type {
  PracticeAttempt,
  ReviewPlanAiDiagnosisResult,
  ReviewPlanDiagnosis,
} from 'shared/review-plan/types';
import { mapReviewPlanDiagnosesToDisplay } from '../reviewPlanDiagnosisDisplayMapper';

describe('mapReviewPlanDiagnosesToDisplay', () => {
  it('根据稳定诊断类型显示当前语言的确定性结论', async () => {
    await i18n.changeLanguage('en');
    const result = mapReviewPlanDiagnosesToDisplay({
      diagnoses: [
        {
          id: 'progress-checkpoint',
          kind: 'progress_checkpoint',
          title: '训练证据正在持续积累',
          detail:
            '当前版本已完成 14 次有效练习，系统会继续根据新自评、复盘和排期更新诊断。',
          tone: 'stable',
          source: 'aggregate',
          evidence: [
            {
              kind: 'metric',
              metricId: 'completed_attempt_count',
              value: 14,
            },
          ],
        },
      ],
    });

    expect(result).toEqual([
      expect.objectContaining({
        title: 'Practice evidence is building',
        detail:
          'This plan version has 14 completed practices. The diagnosis will continue to update as new self-ratings, AI reviews, and schedule data arrive.',
      }),
    ]);
  });

  it('单张连续困难卡也用数量作为聚合标题并把题目保留在证据列表', () => {
    const diagnosis: ReviewPlanDiagnosis = {
      id: 'repeated-difficulty:card-cache',
      kind: 'repeated_difficulty',
      title: '这张卡连续复习仍然吃力',
      detail: '最近两次正式复习都选择了“重来”或“困难”。',
      tone: 'focus',
      source: 'aggregate',
      evidence: [
        { kind: 'practice_attempt', attemptId: 'attempt-cache' },
        { kind: 'card', cardId: 'card-cache' },
      ],
    };
    const attempt: PracticeAttempt = {
      id: 'attempt-cache',
      planId: 'plan-1',
      cardId: 'card-cache',
      audioBindings: [],
      selfRating: 'hard',
      cardSnapshot: {
        cardId: 'card-cache',
        contentVersion: 1,
        questionText: '缓存一致性如何处理失败窗口？',
        capturedAt: 1,
      },
      status: 'completed',
      startedAt: 1,
      completedAt: 2,
    };

    const result = mapReviewPlanDiagnosesToDisplay({
      diagnoses: [diagnosis],
      attempts: [attempt],
    });

    expect(result).toEqual([
      expect.objectContaining({
        id: 'repeated-difficulty',
        title: '1 张卡连续复习仍然吃力',
        relatedCards: [
          expect.objectContaining({
            cardId: 'card-cache',
            title: '缓存一致性如何处理失败窗口？',
          }),
        ],
      }),
    ]);
  });

  it('把AI洞察映射为带置信度、完整度和可下钻证据的独立诊断', () => {
    const aiResult: ReviewPlanAiDiagnosisResult = {
      status: 'partial',
      coverage: {
        requiredTriggerCodes: ['repeated_difficulty', 'ai_coverage_gap'],
        coveredTriggerCodes: ['repeated_difficulty'],
        uncoveredTriggerCodes: ['ai_coverage_gap'],
        coveragePercent: 50,
      },
      proposal: {
        summary: '困难集中在证据组织。',
        confidence: { level: 'medium', reason: '仅覆盖部分练习。' },
        insights: [
          {
            title: '先补齐证据链',
            detail: 'C1 与 C2 都缺少可核对结果。',
            tone: 'focus',
            evidenceRefs: ['C1', 'C2'],
          },
        ],
        actionIntents: [
          {
            kind: 'reprioritize_cards',
            summary: '优先复习两张证据题',
            rationale: '连续困难。',
            targetRefs: ['C1', 'C2'],
          },
        ],
      },
    };

    const result = mapReviewPlanDiagnosesToDisplay({
      diagnoses: [],
      aiResult,
      aiInputCompleteness: {
        availableCardCount: 4,
        includedCardCount: 2,
        availableAttemptCount: 5,
        includedAttemptCount: 4,
        budgetLimited: true,
      },
      planCardIds: ['card-1', 'card-2'],
      cardTitles: { 'card-1': '证据题一', 'card-2': '证据题二' },
    });

    expect(result).toEqual([
      expect.objectContaining({
        provenance: 'ai',
        title: '先补齐证据链',
        confidenceLabel: '中置信度 · 仅覆盖部分练习。',
        completenessLabel:
          '输入覆盖 2/4 张卡、4/5 次练习 · 诊断覆盖 1/2 个信号 · 输出部分可用',
        suggestedAction: '优先复习两张证据题',
        relatedCards: [
          expect.objectContaining({ cardId: 'card-1', title: '证据题一' }),
          expect.objectContaining({ cardId: 'card-2', title: '证据题二' }),
        ],
      }),
    ]);
  });
});
