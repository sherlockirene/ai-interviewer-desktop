// 复习总览反向审查发现的契约缺口守卫测试。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const evaluationTypesPath = resolve(
  process.cwd(),
  'src/shared/review-plan/evaluationTypes.ts'
);
const practiceTypesPath = resolve(
  process.cwd(),
  'src/shared/review-plan/practiceTypes.ts'
);
const progressPath = resolve(
  process.cwd(),
  'src/shared/review-plan/progress.ts'
);
const readyFixturePath = resolve(
  process.cwd(),
  'src/renderer/videoStories/review-plan/shared/reviewPlanOverviewReadyFixture.ts'
);

describe('review plan overview source contracts', () => {
  it('defines a structured evaluation and evidence-backed diagnoses', () => {
    const source = readFileSync(evaluationTypesPath, 'utf8');
    expect(source).toContain('export interface ReviewPlanEvaluation');
    expect(source).toContain('export interface ReviewPlanDiagnosis');
    expect(source).toContain('evidence: ReviewPlanDiagnosisEvidence[]');
  });

  it('makes near-due scheduling an explicit reproducible queue reason', () => {
    const source = readFileSync(practiceTypesPath, 'utf8');
    expect(source).toContain("| 'near_due'");
    expect(source).toContain("| 'scheduled'");
  });

  it('reserves one deterministic plan progress calculator', () => {
    expect(existsSync(progressPath)).toBe(true);
    if (!existsSync(progressPath)) return;
    expect(readFileSync(progressPath, 'utf8')).toContain(
      'calculateReviewPlanProgress'
    );
  });

  it('does not present unsupported draft or forgetting-window facts', () => {
    const source = readFileSync(readyFixturePath, 'utf8');
    expect(source).not.toContain("statusLabel: '草稿'");
    expect(source).not.toContain('遗忘窗口');
    expect(source).not.toContain('即将到期');
    expect(source).not.toContain('建议今天提前复习');
    expect(source).not.toContain('原定今晚到期');
    expect(source).toContain('稍后可复习');
    expect(source).toContain('建议复习时间将在今天稍后到达');
  });

  it('derives ready-state diagnoses from a production-shaped evaluation', () => {
    const source = readFileSync(readyFixturePath, 'utf8');
    expect(source).toContain('reviewPlanEvaluationFixture');
    expect(source).toContain('mapReviewPlanDiagnosesToDisplay');
    expect(source).toContain('reviewPlanDiagnosisAttemptsFixture');
  });

  it('derives displayed stage and plan progress from the shared calculator', () => {
    const source = readFileSync(readyFixturePath, 'utf8');
    expect(source).toContain('reviewPlanProgressFixture');
    expect(source).toContain('calculateReviewPlanProgress');
    expect(source).toContain('reviewPlanProgressFixture.stages.map');
  });
});
