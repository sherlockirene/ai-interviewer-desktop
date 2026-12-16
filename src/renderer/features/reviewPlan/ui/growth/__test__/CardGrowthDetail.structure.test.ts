// 卡片成长详情必须以 Practice 的单卡切换容器扩展成长概览。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const growthDetailPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/growth/CardGrowthDetail.tsx'
);
const waterfallItemPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ui/practice/PracticeAttemptReviewItem.tsx'
);

describe('CardGrowthDetail structure', () => {
  it('由成长页和 Practice 共用的完整 Attempt 展示项组成', () => {
    expect(existsSync(growthDetailPath)).toBe(true);
    expect(existsSync(waterfallItemPath)).toBe(true);

    const growthSource = existsSync(growthDetailPath)
      ? readFileSync(growthDetailPath, 'utf8')
      : '';
    const practiceSource = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/reviewPlan/ui/practice/PracticeCard.tsx'
      ),
      'utf8'
    );

    expect(practiceSource).toContain('PracticeAttemptReviewItem');
    expect(growthSource).toContain('<PracticeCard');
    expect(growthSource).toContain('onPausePractice');
    expect(practiceSource).not.toContain('onPausePractice');
    expect(practiceSource).not.toContain('onOpenGrowth');
    expect(practiceSource).not.toContain('暂停复习');
  });
});
