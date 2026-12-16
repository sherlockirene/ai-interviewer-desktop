// 中文：锁定正式复盘报告的层级样式接线，避免只在实验 Story 中生效。
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const componentPath =
  'src/renderer/features/interview/ui/InterviewReplayReviewSections.tsx';
const stylesheetPath =
  'src/renderer/features/interview/ui/reviewInsights/reviewInsightHierarchy.css';
const componentSource = readFileSync(componentPath, 'utf8');
const stylesheet = existsSync(stylesheetPath)
  ? readFileSync(stylesheetPath, 'utf8')
  : '';
const singleChartSource = readFileSync(
  'src/renderer/features/interview/ui/reviewInsights/SingleCardChartPanel.tsx',
  'utf8'
);
const sessionChartSource = readFileSync(
  'src/renderer/features/interview/ui/reviewInsights/CandidateSessionReviewPresentation.tsx',
  'utf8'
);

describe('正式复盘层级样式', () => {
  it('由生产复盘入口加载，而不是依赖实验 Story 的样式包装', () => {
    expect(componentSource).toContain("import './reviewInsights/reviewInsightHierarchy.css';");
    expect(stylesheet).not.toContain('.review-boundary-preview');
  });

  it('统一单题和整轮容器、标题、结论来源及图表边界', () => {
    expect(stylesheet).toContain('[data-card-review-card]');
    expect(stylesheet).toContain('[data-session-review-card]');
    expect(stylesheet).toContain('[data-review-section-header]');
    expect(stylesheet).toContain('[data-review-narrative-summary]');
    expect(stylesheet).toContain('[data-review-provenance]');
    expect(stylesheet).toContain('[data-single-card-chart]');
    expect(stylesheet).toContain('[data-session-report-chart]');
    expect(stylesheet).toContain('var(--ui-review-area-session-surface)');
    expect(stylesheet).toContain('var(--ui-review-area-single-surface)');
  });

  it('保留整轮浮动图表的标题层级，并覆盖窄屏结论布局', () => {
    expect(singleChartSource).toContain('data-review-chart-content');
    expect(sessionChartSource).toContain('data-review-chart-content');
    expect(stylesheet).toContain('[data-floating-chart-title]');
    expect(stylesheet).toContain('[data-floating-chart-description]');
    expect(stylesheet).toContain('@media (max-width: 640px)');
    expect(stylesheet).toMatch(
      /@media \(max-width: 640px\)[\s\S]*?\[data-session-report-conclusions\][\s\S]*?border-left:\s*0/
    );
  });

  it('为正式面试官整轮报告提供与外扩标题匹配的内容安全边距', () => {
    expect(stylesheet).toMatch(
      /\[data-session-review-card\]\s+\[data-interviewer-session-review\]\s*\{[^}]*padding:\s*0\s+24px\s+28px/
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 960px\)[\s\S]*?\[data-session-review-card\]\s+\[data-interviewer-session-review\][\s\S]*?padding-inline:\s*16px/
    );
    expect(stylesheet).toMatch(
      /@media \(max-width: 640px\)[\s\S]*?\[data-session-review-card\]\s+\[data-interviewer-session-review\][\s\S]*?padding-inline:\s*12px/
    );
  });
});
