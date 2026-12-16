// 复习计划总览正常态组件与 Storybook 入口的结构契约测试。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const OVERVIEW_ROOT = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/overview'
);
const OVERVIEW_MODEL_PATH = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/model/display/reviewPlanOverviewDisplayModel.ts'
);

describe('review plan overview normal-state structure', () => {
  it('separates report, stages, diagnoses and queue responsibilities', () => {
    expect(existsSync(resolve(OVERVIEW_ROOT, 'ReviewPlanOverview.tsx'))).toBe(
      true
    );
    expect(existsSync(resolve(OVERVIEW_ROOT, 'ReviewPlanReport.tsx'))).toBe(true);
    expect(existsSync(resolve(OVERVIEW_ROOT, 'ReviewPlanStages.tsx'))).toBe(true);
    expect(existsSync(resolve(OVERVIEW_ROOT, 'ReviewPlanDiagnoses.tsx'))).toBe(
      true
    );
    expect(existsSync(resolve(OVERVIEW_ROOT, 'ReviewQueuePanel.tsx'))).toBe(true);
  });

  it('provides Ready and every confirmed abnormal Storybook entry', () => {
    const storyPath = resolve(
      OVERVIEW_ROOT,
      '__storybooks__/ReviewPlanOverview.stories.tsx'
    );

    expect(existsSync(storyPath)).toBe(true);
    if (!existsSync(storyPath)) return;

    const source = readFileSync(storyPath, 'utf8');
    expect(source).toContain(
      "title: 'Renderer/ReviewPlan/Overview/ReviewPlanOverview'"
    );
    expect(source).toContain('export const Ready');
    expect(source).not.toContain('export const EmptyPlan');
    expect(source).toContain('export const UsableIncomplete');
    expect(source).toContain('export const BlockedIncomplete');
    expect(source).toContain('export const Generating');
    expect(source).toContain('export const GenerationFailed');
    expect(source).toContain('export const NoTasksToday');
    expect(source).toContain('export const Overdue');
    expect(source).toContain('export const PartialAiData');
    expect(source).toContain('export const Paused');
    expect(source).toContain('export const Completed');
    expect(source).toContain('export const AdjustmentApprovalRequired');
  });

  it('keeps long overview stories scrollable inside the Storybook viewport', () => {
    const storyPath = resolve(
      OVERVIEW_ROOT,
      '__storybooks__/ReviewPlanOverview.stories.tsx'
    );
    const source = readFileSync(storyPath, 'utf8');

    expect(source).toContain('h-screen');
    expect(source).toContain('overflow-y-auto');
    expect(source).toContain('[scrollbar-width:none]');
  });

  it('提供六类确定性诊断与复习前后刷新 Storybook 入口', () => {
    const storyPath = resolve(
      OVERVIEW_ROOT,
      '__storybooks__/ReviewPlanOverview.stories.tsx'
    );
    const fixturePath = resolve(
      OVERVIEW_ROOT,
      '__storybooks__/reviewPlanDiagnosisStateFixtures.ts'
    );
    const storySource = readFileSync(storyPath, 'utf8');

    expect(existsSync(fixturePath)).toBe(true);
    if (!existsSync(fixturePath)) return;
    const fixtureSource = readFileSync(fixturePath, 'utf8');
    expect(fixtureSource).toContain('多张卡连续复习仍然吃力');
    expect(fixtureSource).toContain("title: '1 张卡连续复习仍然吃力'");
    expect(fixtureSource).toContain('当前阶段连续多日没有新增证据');
    expect(fixtureSource).toContain('今日负担已触发顺延保护');
    expect(fixtureSource).toContain('近期 AI 评分出现明显回落');
    expect(fixtureSource).toContain('跨练习判断缺少足够 AI 复盘');
    expect(fixtureSource).toContain('训练证据正在持续积累');
    expect(fixtureSource).toContain('completionDelta: undefined');
    expect(fixtureSource).toContain('recentGrowth.points.slice(0, -1)');
    expect(fixtureSource).toContain("status: 'pending'");
    expect(fixtureSource).toContain("scheduleLabel: '现在可复习'");
    expect(storySource).toContain('export const RepeatedDifficulty');
    expect(storySource).toContain('export const SingleRepeatedDifficulty');
    expect(storySource).toContain('export const StageStagnation');
    expect(storySource).toContain('export const QueueOverload');
    expect(storySource).toContain('export const AiScoreDecline');
    expect(storySource).toContain('export const AiCoverageGap');
    expect(storySource).toContain('export const ProgressCheckpoint');
    expect(storySource).toContain('export const BeforePracticeRefresh');
    expect(storySource).toContain('export const AfterPracticeRefresh');
  });

  it('requires a created plan, completeness and deterministic queue lifecycle states', () => {
    const source = readFileSync(OVERVIEW_MODEL_PATH, 'utf8');
    expect(source).toContain('plan: ReviewPlanHeaderDisplayModel');
    expect(source).toContain(
      'completeness: ReviewPlanCompletenessDisplayModel'
    );
    expect(source).toContain(
      "| 'waiting'"
    );
    expect(source).toContain('status: ReviewPlanLifecycleDisplayStatus');
  });
});
