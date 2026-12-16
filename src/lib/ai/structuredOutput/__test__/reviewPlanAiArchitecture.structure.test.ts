// 计划 AI 任务的 Schema、预算、Provider 边界和生产依赖守门。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (/** 项目根目录相对路径。 */ path: string) =>
  readFileSync(resolve(process.cwd(), path), 'utf8');

describe('review plan AI architecture guard', () => {
  it('诊断和调整都声明任务专属 Schema、上下文选择和后台资源策略', () => {
    for (const path of [
      'src/lib/ai/taskSpecs/reviewPlanDiagnosisTaskSpec.ts',
      'src/lib/ai/taskSpecs/reviewPlanAdjustmentTaskSpec.ts',
    ]) {
      const value = source(path);
      expect(value).toContain('outputJsonSchema');
      expect(value).toContain('contextPolicy');
      expect(value).toContain("latencyClass: 'background'");
      expect(value).not.toMatch(/\b8192\b/);
      expect(value).not.toMatch(/provider(Id)?\s*===/i);
      expect(value).not.toContain('ollama');
    }
  });

  it('Graph 状态只保留 ID 和游标，生产调整不依赖 Story fixture', () => {
    const graphTypes = source('src/shared/review-plan/graphTypes.ts');
    expect(graphTypes).not.toMatch(/answer(Text)?|audio|prompt|resume|jobDescription/i);
    for (const path of [
      'src/renderer/application/domain/reviewPlan/ReviewPlanAdjustmentService.ts',
      'src/renderer/features/reviewPlan/ReviewPlanOverview.container.tsx',
      'src/renderer/features/reviewPlan/model/reviewPlanAdjustmentDisplayMapper.ts',
    ]) {
      expect(source(path)).not.toContain('__storybooks__');
    }
  });
});
