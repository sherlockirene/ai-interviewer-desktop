// 整页配色层次回归：约束大面积表面及交互反馈，不锁死具体主题色值。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** 中文：按明暗选择器读取中央六位色值，避免测试复制生产调色板。 */
function palette(mode: 'light' | 'dark') {
  const css = readFileSync('src/renderer/shared/ui/theme/theme.css', 'utf8');
  const start = css.indexOf(`[data-ui-theme][data-theme-mode="${mode}"] {`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*(#[\da-f]{6})\s*;/gi)].map(match => [
      match[1], match[2],
    ])
  );
}

/** 中文：颜色参数为中央色表的六位 sRGB 值，返回相对亮度。 */
function luminance(color: string) {
  const channels = [1, 3, 5].map(offset => {
    const value = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

/** 中文：比较两个表面或文字与表面的可见对比，不使用透明度假装层次。 */
function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe('整页主题视觉层次', () => {
  for (const mode of ['light', 'dark'] as const) {
    it(`${mode} 内区与卡片相邻，不以大块重灰争抢内容`, () => {
      const colors = palette(mode);
      const difference = contrast(colors['--secondary'], colors['--card']);
      expect(difference).toBeGreaterThan(1.03);
      expect(difference).toBeLessThan(mode === 'light' ? 1.13 : 1.2);
    });

    it(`${mode} 所有文字层级在侧栏、内区和浮层保持可读`, () => {
      const colors = palette(mode);
      for (const text of ['--foreground', '--muted-foreground', '--ui-text-subtle']) {
        for (const surface of ['--ui-surface-sidebar', '--secondary', '--popover']) {
          expect(contrast(colors[text], colors[surface])).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    it(`${mode} 悬停边界有独立中性反馈且不降低字段辨识度`, () => {
      const colors = palette(mode);
      expect(colors['--ui-input-border-hover']).toBeDefined();
      expect(colors['--ui-input-border-hover']).not.toBe(colors['--ui-input-border']);
      expect(contrast(colors['--ui-input-border-hover'], colors['--ui-surface-input']))
        .toBeGreaterThanOrEqual(3);
    });
  }

  it('普通及复合字段悬停消费同一角色，焦点仍由原位置单轮廓承担', () => {
    const css = readFileSync('src/renderer/shared/ui/theme/themeFields.css', 'utf8');
    expect(css).toContain('.ui-field-shell):hover');
    expect(css).toContain('border-color: var(--ui-input-border-hover)');
    expect(css).toContain('box-shadow: inset 0 0 0 2px var(--ui-field-outline)');
  });

  it('主编辑容器和复盘图表使用内容卡片层，不冒充内部控件层', () => {
    // 中文：仅约束大面积内容表面的职责，内部按钮与状态块仍保留原角色。
    for (const file of [
      'pendingQuestionPanel/PendingQuestionPanelView.tsx',
      'reviewInsights/CandidateSessionReviewPresentation.tsx',
    ]) {
      const source = readFileSync(`src/renderer/features/interview/ui/${file}`, 'utf8');
      expect(source).toContain('bg-[var(--ui-surface-card)]');
    }
  });
});
