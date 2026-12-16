// 复习总览全局弹层编排边界测试。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const featureRoot = resolve(process.cwd(), 'src/renderer/features/reviewPlan');
const overlaysPath = resolve(featureRoot, 'ReviewPlanOverviewOverlays.tsx');
const containerPath = resolve(
  featureRoot,
  'ReviewPlanOverview.container.tsx'
);
const mainBranchPath = resolve(
  featureRoot,
  'ReviewPlanOverviewMainBranch.tsx'
);

describe('ReviewPlanOverview global overlay boundary', () => {
  it('将全局弹层编排抽成独立模块并由总览容器接入', () => {
    expect(existsSync(overlaysPath)).toBe(true);
    const overlays = readFileSync(overlaysPath, 'utf8');
    const container = readFileSync(containerPath, 'utf8');
    const mainBranch = readFileSync(mainBranchPath, 'utf8');

    expect(overlays).toContain('export const ReviewPlanOverviewOverlays');
    expect(overlays).toContain('ReviewPlanGenerationOverlay');
    expect(overlays).toContain('ReviewActionReminderDialog');
    expect(overlays).toContain('ReviewPlanDeleteDialog');
    expect(container).toContain('<ReviewPlanOverviewMainBranch');
    expect(mainBranch).toContain('<ReviewPlanOverviewOverlays');
  });
});
