// 语义色表契约与对比度检查；真实浏览器继承另由作用域和视觉验收覆盖。
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sheetPath = resolve('src/renderer/shared/ui/theme/theme.css');

/** 获取色表；缺失时由断言明确报告功能缺口。 */
function sheet() {
  expect(existsSync(sheetPath)).toBe(true);
  return readFileSync(sheetPath, 'utf8');
}

/** 从指定选择器读取语义字段，不复制生产色表。 */
function tokens(selector: string) {
  const css = sheet();
  const start = css.indexOf(`${selector} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*(#[\da-f]{6})\s*;/gi)].map(match => [
      match[1], match[2],
    ])
  );
}

/** 按 sRGB 相对亮度计算对比度；参数为六位颜色值。 */
function contrast(a: string, b: string) {
  const luminance = (color: string) => {
    const channels = [1, 3, 5].map(offset => {
      const channel = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe('themeStyles', () => {
  it('全局基础色只由中央色表定义，保留现有 dark 入口', () => {
    expect(readFileSync(resolve('src/renderer/globals.css'), 'utf8')).toContain(
      '@import "./shared/ui/theme/theme.css";'
    );
    expect(readFileSync(resolve('src/renderer/globals.css'), 'utf8')).not.toMatch(/--(?:background|foreground|chart-\d|sidebar):/);
    expect(sheet()).toContain(':root');
    expect(readFileSync(resolve('src/renderer/index.html'), 'utf8')).toContain('class="dark"');
  });

  it('Storybook 预览加载正式主题色表，避免语义变量缺失导致组件背景透明', () => {
    const preview = readFileSync(resolve('.storybook/preview.ts'), 'utf8');
    expect(preview).toContain(
      "import '../src/renderer/shared/ui/theme/theme.css';"
    );
  });

  it('共享表面同时消费语义背景和文字，不保留深色本地回退', () => {
    const source = readFileSync('src/renderer/shared/ui/shared/ui/surfaceStyles.ts', 'utf8');
    expect(source).toContain('--ui-surface-base');
    expect(source).toContain('--ui-surface-card');
    expect(source).not.toMatch(/zinc-|emerald-|ring-white|rgba\(|#[\da-f]{3,8}/i);
    const fields = readFileSync('src/renderer/features/settings/ui/SettingsPage/fieldStyles.ts', 'utf8');
    expect(fields).not.toMatch(/#[\da-f]{3,8}/i);
  });

  for (const mode of ['light', 'dark']) {
    it(`${mode} 正文和提示文字在三个表面均可读`, () => {
      const palette = tokens(`[data-ui-theme][data-theme-mode="${mode}"]`);
      for (const text of ['--foreground', '--muted-foreground', '--ui-text-subtle']) {
        for (const surface of ['--background', '--card', '--ui-surface-input']) {
          expect(contrast(palette[text], palette[surface])).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrast(palette['--ui-input-border'], palette['--ui-surface-input'])).toBeGreaterThanOrEqual(3);
    });

    for (const accent of ['mint', 'blue', 'violet']) {
      it(`${mode}/${accent} 操作与焦点可辨，不覆盖状态色`, () => {
        const palette = tokens(`[data-ui-theme][data-theme-mode="${mode}"]`);
        const action = tokens(`[data-ui-theme][data-theme-mode="${mode}"][data-theme-accent="${accent}"]`);
        expect(contrast(action['--ui-action'], action['--ui-action-foreground'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(action['--ui-action'], palette['--card'])).toBeGreaterThanOrEqual(3);
        expect(Object.keys(action)).not.toContain('--ui-status-error');
        expect(Object.keys(action)).not.toContain('--accent');
      });
    }
  }

  it('珍珠石墨复盘区域使用确认过的明暗表面层级，独立于主题强调色', () => {
    const expected = {
      light: {
        '--ui-review-area-single-surface': '#fcfcfd',
        '--ui-review-area-single-border': '#c9ced6',
        '--ui-review-area-session-surface': '#eaedf1',
        '--ui-review-area-session-border': '#c4cad3',
        '--ui-review-diagnosis-surface': '#e1e4e9',
        '--ui-review-diagnosis-border': '#c1c7d0',
      },
      dark: {
        '--ui-review-area-single-surface': '#22252b',
        '--ui-review-area-single-border': '#3b4048',
        '--ui-review-area-session-surface': '#292d34',
        '--ui-review-area-session-border': '#464b54',
        '--ui-review-diagnosis-surface': '#30343b',
        '--ui-review-diagnosis-border': '#484d56',
      },
    } as const;

    for (const mode of ['light', 'dark'] as const) {
      const palette = tokens(`[data-ui-theme][data-theme-mode="${mode}"]`);
      for (const [token, color] of Object.entries(expected[mode])) {
        expect(palette[token]).toBe(color);
      }
    }
    expect(sheet()).toContain('--ui-review-diagnosis-action-surface: transparent');
    expect(sheet()).toContain('--ui-review-diagnosis-action-border: transparent');
  });

  it('减少动态效果规则只作用于主题范围', () => {
    expect(sheet()).toContain('@media (prefers-reduced-motion: reduce)');
    expect(sheet()).toContain('[data-ui-theme] *');
    expect(sheet()).toContain('--ui-motion-control: 120ms');
    expect(sheet()).toContain('--ui-motion-panel: 180ms');
  });
});
