// 中文：覆盖设置分类侧栏的拖拽、键盘调整与宽度记忆。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18n';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SettingsPageShell } from '../SettingsPageShell';
import { SETTINGS_NAVIGATION_WIDTH_STORAGE_KEY } from '../settingsNavigationWidth';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

const renderSettingsShell = () =>
  render(
    <SettingsPageShell
      isEmbedded={false}
      header={<div>设置</div>}
      sectionNav={<nav aria-label="设置分类">设置分类导航</nav>}
    >
      <div>设置内容</div>
    </SettingsPageShell>
  );

describe('SettingsPageShell 分类侧栏尺寸调整', () => {
  it('提供有边界且可访问的垂直分隔条', () => {
    renderSettingsShell();

    const separator = screen.getByRole('separator');

    expect(separator.getAttribute('aria-label')).toBe('调整设置分类栏宽度');
    expect(separator.getAttribute('aria-valuemin')).toBe('176');
    expect(separator.getAttribute('aria-valuemax')).toBe('320');
    expect(separator.getAttribute('aria-valuenow')).toBe('224');
  });

  it('通过键盘微调宽度并保存用户偏好', () => {
    renderSettingsShell();
    const separator = screen.getByRole('separator');

    fireEvent.keyDown(separator, { key: 'ArrowRight' });

    expect(separator.getAttribute('aria-valuenow')).toBe('236');
    expect(
      window.localStorage.getItem(SETTINGS_NAVIGATION_WIDTH_STORAGE_KEY)
    ).toBe('236');
  });

  it('拖动分隔条调整侧栏，并限制最大宽度', () => {
    renderSettingsShell();
    const separator = screen.getByRole('separator');

    fireEvent.pointerDown(separator, { clientX: 224, pointerId: 1 });
    fireEvent.pointerMove(separator, { clientX: 280, pointerId: 1 });
    expect(separator.getAttribute('aria-valuenow')).toBe('280');

    fireEvent.pointerMove(separator, { clientX: 500, pointerId: 1 });
    fireEvent.pointerUp(separator, { clientX: 500, pointerId: 1 });
    expect(separator.getAttribute('aria-valuenow')).toBe('320');
  });

  it('重新打开设置壳时恢复上次调整的宽度', () => {
    window.localStorage.setItem(SETTINGS_NAVIGATION_WIDTH_STORAGE_KEY, '276');
    renderSettingsShell();

    expect(
      screen
        .getByRole('separator')
        .getAttribute('aria-valuenow')
    ).toBe('276');
  });
});
