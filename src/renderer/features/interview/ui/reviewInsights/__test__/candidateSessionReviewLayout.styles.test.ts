import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const stylesheet = readFileSync(
  'src/renderer/features/interview/ui/reviewInsights/candidateSessionReviewLayout.css',
  'utf8'
);

describe('整轮复盘外层边界', () => {
  it('与主页面其余一级内容卡片共用完整内容宽度', () => {
    const rule = stylesheet.match(
      /\[data-session-review-card\]:has\(\.candidate-session-review\)\s*\{([^}]*)\}/
    )?.[1];

    expect(rule).toBeDefined();
    expect(rule).toMatch(/width:\s*100%\s*;/);
    expect(rule).toMatch(/margin-inline:\s*0\s*;/);
    expect(rule).not.toMatch(/max-width|margin-inline:\s*auto/);
  });
});
