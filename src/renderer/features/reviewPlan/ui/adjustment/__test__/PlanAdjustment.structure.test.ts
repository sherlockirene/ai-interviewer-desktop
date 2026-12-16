// 计划调整阶段只交付正常态 Story，不接入 AI 或业务服务。
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const storyPath =
  'src/renderer/features/reviewPlan/ui/adjustment/__storybooks__/PlanAdjustment.stories.tsx';

describe('PlanAdjustment story structure', () => {
  it('提供小调整已应用和重大调整待确认两个验收入口', () => {
    expect(existsSync(storyPath)).toBe(true);
    const source = existsSync(storyPath) ? readFileSync(storyPath, 'utf8') : '';

    expect(source).toContain('export const AutoApplied');
    expect(source).toContain('export const ApprovalRequired');
    expect(source).toContain('PlanAdjustmentSummary');
    expect(source).toContain('PlanChangeApproval');
    expect(source).toContain('PlanAdjustmentRecovery');
    expect(source).toContain('export const VersionConflict');
    expect(source).toContain('export const Rejected');
    expect(source).toContain('export const RequestTimeout');
    expect(source).toContain('export const Recovering');
    expect(source).toContain('export const CheckpointError');
    expect(source).not.toContain('generateAnswer');
    expect(source).not.toContain('LangGraph');
  });

  it('调整详情 Story 的外层背景跟随应用主题，而不是固定深色', () => {
    const storyPath =
      'src/renderer/features/reviewPlan/ui/adjustment/__storybooks__/PlanAdjustment.stories.tsx';
    const source = existsSync(storyPath) ? readFileSync(storyPath, 'utf8') : '';

    expect(source).toContain('bg-[var(--ui-surface-base)]');
    expect(source).toContain('text-[var(--ui-text-primary)]');
    expect(source).not.toContain('bg-zinc-950');
  });
});
