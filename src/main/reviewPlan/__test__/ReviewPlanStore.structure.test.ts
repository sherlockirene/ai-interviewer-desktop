// 复习计划本地真相源的结构边界测试。
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('ReviewPlanStore structure', () => {
  it('使用独立计划表引用既有 Cards，而不创建重复卡片真相源', () => {
    const storePath = path.resolve(
      process.cwd(),
      'src/main/reviewPlan/ReviewPlanStore.ts'
    );
    const schemaPath = path.resolve(
      process.cwd(),
      'src/main/reviewPlan/reviewPlanDbInit.ts'
    );

    expect(fs.existsSync(storePath)).toBe(true);
    expect(fs.existsSync(schemaPath)).toBe(true);
    if (!fs.existsSync(storePath) || !fs.existsSync(schemaPath)) return;
    const source = `${fs.readFileSync(storePath, 'utf8')}\n${fs.readFileSync(schemaPath, 'utf8')}`;

    expect(source).toContain('ReviewPlans');
    expect(source).toContain('ReviewPlanVersions');
    expect(source).toContain('ReviewPlanCards');
    expect(source).toContain('PracticeAttempts');
    expect(source).toContain('CardMemoryStates');
    expect(source).toContain('ReviewPlanGraphCheckpoints');
    expect(source).toContain('createPlan:');
    expect(source).toContain('commitPlanVersion:');
    expect(source).toContain('savePracticeAttempt:');
    expect(source).toContain('saveCardMemoryState:');
    expect(source).toContain('saveDailyQueueSnapshot:');
    expect(source).toContain('saveGraphCheckpoint:');
    expect(source).toContain('saveStudyDirectionProposal:');
    expect(source).toContain('saveArtifact:');
    expect(source).toContain('listPlans:');
    expect(source).toContain('getCurrentPlanBundle:');
    expect(source).toContain('updatePlanStatus:');
    expect(source).not.toContain('LearningCards');
  });
});
