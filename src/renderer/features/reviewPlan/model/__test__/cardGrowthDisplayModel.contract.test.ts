// 卡片成长详情必须复用 Practice 的真实卡片与 Attempt 结构，不建立第二套事实源。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const modelPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/model/display/cardGrowthDisplayModel.ts'
);

describe('CardGrowthDisplayModel contract', () => {
  it('直接持有完整 Practice 展示模型，不复制卡片与 Attempt 事实源', () => {
    const source = readFileSync(modelPath, 'utf8');

    expect(source).toContain('PracticeCardDisplayModel');
    expect(source).toContain('practice: PracticeCardDisplayModel');
    expect(source).not.toContain('PracticeCardContentDisplayModel');
    expect(source).not.toContain('PracticeAttemptHistoryDisplayModel');
    expect(source).not.toContain('SelectedPracticeAttemptDisplayModel');
    expect(source).not.toContain('PracticeAttemptListItemDisplayModel');
    expect(source).not.toContain('PracticeAudioSegmentDisplayModel');
    expect(source).not.toContain('aiReviewArtifactId');
  });
});
