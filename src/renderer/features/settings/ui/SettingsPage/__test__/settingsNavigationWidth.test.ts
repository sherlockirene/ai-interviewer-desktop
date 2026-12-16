// 中文：锁定设置侧栏宽度的默认值、边界和本机持久化行为。
// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import {
  clampSettingsNavigationWidth,
  readSettingsNavigationWidth,
  SETTINGS_NAVIGATION_WIDTH,
  SETTINGS_NAVIGATION_WIDTH_STORAGE_KEY,
  writeSettingsNavigationWidth,
} from '../settingsNavigationWidth';

describe('settingsNavigationWidth', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('没有已保存值时使用舒适的默认宽度', () => {
    expect(readSettingsNavigationWidth()).toBe(
      SETTINGS_NAVIGATION_WIDTH.default
    );
  });

  it('将过窄或过宽的值限制在可用范围内', () => {
    expect(
      clampSettingsNavigationWidth(SETTINGS_NAVIGATION_WIDTH.min - 20)
    ).toBe(SETTINGS_NAVIGATION_WIDTH.min);
    expect(
      clampSettingsNavigationWidth(SETTINGS_NAVIGATION_WIDTH.max + 20)
    ).toBe(SETTINGS_NAVIGATION_WIDTH.max);
  });

  it('持久化并读取有效宽度，忽略无效值', () => {
    writeSettingsNavigationWidth(280);
    expect(readSettingsNavigationWidth()).toBe(280);

    window.localStorage.setItem(SETTINGS_NAVIGATION_WIDTH_STORAGE_KEY, 'wide');
    expect(readSettingsNavigationWidth()).toBe(
      SETTINGS_NAVIGATION_WIDTH.default
    );
  });
});
