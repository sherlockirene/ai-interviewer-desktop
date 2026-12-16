// 主题解析契约：仅测试 UI 偏好，不依赖 DOM、Store 或系统接口。
import { describe, expect, it } from 'vitest';

import { resolveThemePreferences } from '../themePreferences';

describe('resolveThemePreferences', () => {
  it('缺省使用深色和青绿主题', () => {
    expect(resolveThemePreferences(undefined, false)).toEqual({
      mode: 'dark',
      accent: 'mint',
    });
  });

  it.each(['light', 'dark'] as const)('保留显式外观 %s', (mode) => {
    expect(resolveThemePreferences({ mode }, mode === 'light').mode).toBe(mode);
  });

  it.each([
    [true, 'dark'],
    [false, 'light'],
  ] as const)('system 使用外部明暗值 %s', (systemDark, mode) => {
    expect(resolveThemePreferences({ mode: 'system' }, systemDark).mode).toBe(
      mode
    );
  });

  it.each(['mint', 'blue', 'violet'] as const)('保留主题色 %s', (accent) => {
    expect(resolveThemePreferences({ mode: 'light', accent }, false)).toEqual({
      mode: 'light',
      accent,
    });
  });

  it.each([null, 42, 'dark', [], { mode: 'invalid', accent: '#00ff00' }])(
    '非法偏好 %j 回到明确默认值',
    (input) => {
      expect(resolveThemePreferences(input, false)).toEqual({
        mode: 'dark',
        accent: 'mint',
      });
    }
  );

  it('单个非法字段不覆盖另一个合法字段', () => {
    expect(
      resolveThemePreferences({ mode: 'invalid', accent: 'blue' }, false)
    ).toEqual({ mode: 'dark', accent: 'blue' });
    expect(
      resolveThemePreferences({ mode: 'light', accent: 'invalid' }, true)
    ).toEqual({ mode: 'light', accent: 'mint' });
  });

  it('不修改调用方偏好，每次返回独立结果', () => {
    const input = Object.freeze({ mode: 'system', accent: 'violet' });
    const first = resolveThemePreferences(input, true);
    const second = resolveThemePreferences(input, false);
    expect(first).toEqual({ mode: 'dark', accent: 'violet' });
    expect(second).toEqual({ mode: 'light', accent: 'violet' });
    expect(first).not.toBe(second);
    expect(input).toEqual({ mode: 'system', accent: 'violet' });
  });
});
