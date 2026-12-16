// 复习方向建议正常态组件与 Storybook 入口的结构契约测试。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIRECTIONS_ROOT = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/directions'
);

describe('review direction normal-state structure', () => {
  it('provides separate direction and destination components', () => {
    const sectionPath = resolve(DIRECTIONS_ROOT, 'ReviewDirectionSection.tsx');
    const dialogPath = resolve(DIRECTIONS_ROOT, 'PlanDestinationDialog.tsx');

    expect(existsSync(sectionPath)).toBe(true);
    expect(existsSync(dialogPath)).toBe(true);
  });

  it('provides ready and confirmed abnormal-state Storybook entries', () => {
    const storyPath = resolve(
      DIRECTIONS_ROOT,
      '__storybooks__/ReviewDirectionSection.stories.tsx'
    );

    expect(existsSync(storyPath)).toBe(true);
    if (!existsSync(storyPath)) return;

    const source = readFileSync(storyPath, 'utf8');
    expect(source).toContain(
      "title: 'Renderer/ReviewPlan/Directions/ReviewDirectionSection'"
    );
    expect(source).toContain('export const Ready');
    expect(source).toContain('export const Loading');
    expect(source).toContain('export const Partial');
    expect(source).toContain('export const Stale');
    expect(source).toContain('export const Empty');
    expect(source).toContain('export const GenerationError');
    expect(source).toContain('export const VersionConflict');
  });
});
