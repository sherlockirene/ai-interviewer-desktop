// 中文：验证字体偏好作为通用外观设置行的紧凑展示与选择行为。
// @vitest-environment jsdom
import * as React from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import i18n from 'i18n';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SettingsTypographyPreview } from '../__storybooks__/SettingsTypographyPreview';

afterEach(() => {
  cleanup();
  delete (window as Window & { queryLocalFonts?: unknown }).queryLocalFonts;
});
beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

describe('SettingsTypographyPreview', () => {
  it('默认在通用与外观分组中紧凑展示字体，不展开系统字体列表', () => {
    const view = render(<SettingsTypographyPreview />);

    expect(
      view.getByRole('heading', { name: '通用与外观' })
    ).toBeTruthy();
    expect(view.getByRole('heading', { name: '退出确认' })).toBeTruthy();
    expect(
      view.container.querySelector('[data-settings-module-card="quit-confirm"]')
    ).toBeTruthy();
    expect(view.getByTestId('settings-appearance-card')).toBeTruthy();
    expect(view.getByTestId('settings-ui-controls-card')).toBeTruthy();
    expect(view.getByRole('heading', { name: '界面控制' })).toBeTruthy();
    expect(
      view.container.querySelector('[aria-hidden="true"][class*="border-t"]')
    ).toBeNull();
    expect(view.getByText('界面字体')).toBeTruthy();
    expect(view.getByRole('button', { name: /系统默认/ })).toBeTruthy();
    expect(
      view.queryByRole('searchbox', { name: '搜索已安装字体' })
    ).toBeNull();
    expect(view.container.querySelector('input[type="file"]')).toBeNull();
    const scaleSlider = view.getByRole('slider', { name: '界面字号比例' });
    expect(scaleSlider.getAttribute('min')).toBe('90');
    expect(scaleSlider.getAttribute('max')).toBe('130');
    expect(scaleSlider.getAttribute('step')).toBe('5');
    expect(scaleSlider.getAttribute('aria-valuetext')).toBe('100%');
    expect(view.getByTestId('font-scale-value').textContent).toBe('100%');
  });

  it('调整字号比例时，页面级预览同步应用精确比例', () => {
    const view = render(<SettingsTypographyPreview />);

    fireEvent.change(view.getByRole('slider', { name: '界面字号比例' }), {
      target: { value: '115' },
    });

    const preview = view.getByTestId('typography-preview-scale');
    expect(preview.getAttribute('data-ui-font-scale')).toBe('115');
    expect(
      (preview as HTMLElement).style.getPropertyValue('--ui-font-scale')
    ).toBe('1.15');
    expect(view.getByTestId('font-scale-value').textContent).toBe('115%');
  });

  it('允许 Storybook 直接展示最大字号状态', () => {
    const view = render(<SettingsTypographyPreview initialFontScale={130} />);

    expect(
      view
        .getByRole('slider', { name: '界面字号比例' })
        .getAttribute('aria-valuetext')
    ).toBe('130%');
    expect(
      view
        .getByTestId('typography-preview-scale')
        .getAttribute('data-ui-font-scale')
    ).toBe('130');
  });

  it('字号偏离默认值后可一键恢复至100%', () => {
    const view = render(<SettingsTypographyPreview initialFontScale={130} />);

    fireEvent.click(view.getByRole('button', { name: '恢复默认' }));

    expect((view.getByTestId('font-scale-slider') as HTMLInputElement).value).toBe(
      '100'
    );
    expect(view.getByTestId('font-scale-value').textContent).toBe('100%');
    expect(
      (view.getByTestId('typography-preview-scale') as HTMLElement).style.getPropertyValue(
        '--ui-font-scale'
      )
    ).toBe('1');
  });

  it('按需展开真实字体目录，搜索并选择后立即更新当前字体预览', async () => {
    (window as Window & { queryLocalFonts?: () => Promise<unknown[]> }).queryLocalFonts =
      async () => [
        { family: 'Menlo', fullName: 'Menlo Regular' },
        { family: 'PingFang SC', fullName: 'PingFang SC Regular' },
      ];
    const view = render(<SettingsTypographyPreview />);

    fireEvent.click(view.getByRole('button', { name: /系统默认/ }));
    await waitFor(() => expect(view.getByRole('radio', { name: 'Menlo' })).toBeTruthy());
    const search = view.getByRole('searchbox', {
      name: '搜索已安装字体',
    });
    fireEvent.change(search, { target: { value: 'menlo' } });

    const menlo = view.getByRole('radio', { name: /Menlo/ });
    expect(view.queryByRole('radio', { name: /PingFang SC/ })).toBeNull();
    fireEvent.click(menlo);

    expect(view.getByRole('button', { name: /Menlo/ })).toBeTruthy();
    expect(
      view.queryByRole('searchbox', { name: '搜索已安装字体' })
    ).toBeNull();
    expect(view.getByTestId('font-sample').getAttribute('style')).toContain(
      'Menlo'
    );
  });

});
