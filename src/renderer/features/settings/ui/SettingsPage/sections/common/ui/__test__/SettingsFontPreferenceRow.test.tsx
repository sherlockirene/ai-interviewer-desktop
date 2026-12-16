// @vitest-environment jsdom
// 中文：正式字体行仅在用户打开时枚举系统字体，并提交实际选择。
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import i18n from 'i18n';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { SettingsFontPreferenceRow } from '../SettingsFontPreferenceRow';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

describe('SettingsFontPreferenceRow', () => {
  it('默认简洁呈现当前字体，不在页面加载时读取系统字体', () => {
    const loadSystemFonts = vi.fn().mockResolvedValue(['Avenir Next']);
    const view = render(
      <SettingsFontPreferenceRow
        value={null}
        onChange={() => undefined}
        loadSystemFonts={loadSystemFonts}
      />
    );

    expect(view.getByText('界面字体')).toBeTruthy();
    expect(view.getByRole('button', { name: /系统默认/ })).toBeTruthy();
    expect(loadSystemFonts).not.toHaveBeenCalled();
    expect(view.queryByRole('searchbox', { name: '搜索已安装字体' })).toBeNull();
  });

  it('用户打开后加载系统字体，选择后提交家族名并关闭列表', async () => {
    const loadSystemFonts = vi
      .fn()
      .mockResolvedValue(['Avenir Next', 'PingFang SC']);
    const onChange = vi.fn();
    const view = render(
      <SettingsFontPreferenceRow
        value={null}
        onChange={onChange}
        loadSystemFonts={loadSystemFonts}
      />
    );

    fireEvent.click(view.getByRole('button', { name: /系统默认/ }));
    await waitFor(() => expect(loadSystemFonts).toHaveBeenCalledTimes(1));
    fireEvent.change(view.getByRole('searchbox', { name: '搜索已安装字体' }), {
      target: { value: 'ping' },
    });
    fireEvent.click(view.getByRole('radio', { name: 'PingFang SC' }));

    expect(onChange).toHaveBeenCalledWith('PingFang SC');
    expect(view.queryByRole('searchbox', { name: '搜索已安装字体' })).toBeNull();
  });

  it('字体列表使用独立的不透明弹层容器，不继承设置项的标签布局', async () => {
    const view = render(
      <SettingsFontPreferenceRow
        value={null}
        onChange={() => undefined}
        loadSystemFonts={async () => ['Avenir Next']}
      />
    );

    fireEvent.click(view.getByRole('button', { name: /系统默认/ }));
    const popover = await view.findByRole('dialog', { name: '已安装字体' });

    expect(popover.getAttribute('data-settings-font-picker')).toBe('true');
    expect(popover.className).toContain('settings-font-picker-popover');
    expect(popover.parentElement).toBe(document.body);
    expect(popover.style.position).toBe('fixed');
    expect(popover.querySelector('fieldset')).toBeNull();
    expect(popover.querySelector('[data-font-search-wrapper]')).toBeTruthy();
    expect(popover.querySelector('[data-font-option]')).toBeTruthy();
  });

  it('字体弹层保留在当前主题作用域内，搜索框才能使用统一字段焦点样式', async () => {
    const view = render(
      <ThemeScope preferences={{ mode: 'dark', accent: 'violet' }}>
        <SettingsFontPreferenceRow
          value={null}
          onChange={() => undefined}
          loadSystemFonts={async () => ['Avenir Next']}
        />
      </ThemeScope>
    );

    fireEvent.click(view.getByRole('button', { name: /系统默认/ }));
    const popover = await view.findByRole('dialog', { name: '已安装字体' });
    const search = view.getByRole('searchbox', { name: '搜索已安装字体' });

    expect(popover.closest('[data-ui-theme]')?.getAttribute('data-theme-mode')).toBe('dark');
    expect(search.className).toContain('ui-field');
  });

  it('字体目录可以滚动，但不显示独立滚动条', async () => {
    const view = render(
      <SettingsFontPreferenceRow
        value={null}
        onChange={() => undefined}
        loadSystemFonts={async () => ['Avenir Next', 'PingFang SC']}
      />
    );

    fireEvent.click(view.getByRole('button', { name: /系统默认/ }));
    const popover = await view.findByRole('dialog', { name: '已安装字体' });
    const list = popover.querySelector('[data-font-option-list]');

    expect(list?.className).toContain('[scrollbar-width:none]');
    expect(list?.className).toContain('[&::-webkit-scrollbar]:hidden');
  });

  it('系统权限或读取失败时显示原因和重试入口', async () => {
    const loadSystemFonts = vi
      .fn()
      .mockRejectedValueOnce(new Error('permission-denied'))
      .mockResolvedValueOnce(['Avenir Next']);
    const view = render(
      <SettingsFontPreferenceRow
        value={null}
        onChange={() => undefined}
        loadSystemFonts={loadSystemFonts}
      />
    );

    fireEvent.click(view.getByRole('button', { name: /系统默认/ }));
    await waitFor(() => expect(view.getByText('暂时无法读取字体列表')).toBeTruthy());
    fireEvent.click(view.getByRole('button', { name: '重试' }));
    await waitFor(() => expect(view.getByRole('radio', { name: 'Avenir Next' })).toBeTruthy());
    expect(loadSystemFonts).toHaveBeenCalledTimes(2);
  });

  it('读取失败时仍可直接恢复系统默认字体', async () => {
    const loadSystemFonts = vi.fn().mockRejectedValue(new Error('permission-denied'));
    const onChange = vi.fn();
    const view = render(
      <SettingsFontPreferenceRow
        value="Georgia"
        onChange={onChange}
        loadSystemFonts={loadSystemFonts}
      />
    );

    fireEvent.click(view.getByRole('button', { name: /Georgia/ }));
    await waitFor(() => expect(view.getByText('暂时无法读取字体列表')).toBeTruthy());
    fireEvent.click(view.getByRole('button', { name: '使用系统默认字体' }));

    expect(onChange).toHaveBeenCalledWith(null);
    expect(view.queryByText('暂时无法读取字体列表')).toBeNull();
  });

  it('字体目录读取没有响应时结束加载并提供恢复入口', async () => {
    vi.useFakeTimers();
    const loadSystemFonts = vi.fn(
      () => new Promise<readonly string[]>(() => undefined)
    );
    const view = render(
      <SettingsFontPreferenceRow
        value="Georgia"
        onChange={() => undefined}
        loadSystemFonts={loadSystemFonts}
      />
    );

    fireEvent.click(view.getByRole('button', { name: /Georgia/ }));
    expect(view.getByText('正在读取系统字体…')).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });

    expect(view.getByText('暂时无法读取字体列表')).toBeTruthy();
    expect(view.getByRole('button', { name: '使用系统默认字体' })).toBeTruthy();
  });

  it('保留系统默认作为可恢复选项，外部设置变化后同步显示', () => {
    const view = render(
      <SettingsFontPreferenceRow value="Georgia" onChange={() => undefined} />
    );
    expect(view.getByRole('button', { name: /Georgia/ })).toBeTruthy();

    view.rerender(
      <SettingsFontPreferenceRow value={null} onChange={() => undefined} />
    );
    expect(view.getByRole('button', { name: /系统默认/ })).toBeTruthy();
  });
});
