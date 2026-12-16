import { describe, expect, it } from 'vitest';
import { findHardcodedExpressionStrings } from '../check-hardcoded-strings';

describe('review copy hardcoded-string scanner', () => {
  it('flags map literals but ignores i18n fallback arguments', () => {
    const violations = findHardcodedExpressionStrings(`
      const legacy = { title: '未接入翻译的标题' };
      const proxy = createI18nTextProxy('reviewPlan', 'ui.page', {
        title: '代理回退文案',
      });
    `);

    expect(violations.map(item => item.text)).toEqual(['未接入翻译的标题']);
  });

  it('ignores utility class literals and SVG metadata', () => {
    const violations = findHardcodedExpressionStrings(`
      const className = 'flex items-center rounded-md border px-2 py-1';
      const preserveAspectRatio = 'xMidYMid meet';
    `);

    expect(violations).toEqual([]);
  });

  it('排除完整 CSS 混色表达式，但仍识别包含样式术语的文案', () => {
    const violations = findHardcodedExpressionStrings(`
      const borderColor = \`color-mix(in srgb, \${activeColor} 33%, var(--ui-border))\`;
      const background = 'color-mix(in srgb, var(--ui-action) 9%, transparent)';
      const title = 'Configure color mixing';
    `);
    expect(violations.map(item => item.text)).toEqual(['Configure color mixing']);
  });
});
