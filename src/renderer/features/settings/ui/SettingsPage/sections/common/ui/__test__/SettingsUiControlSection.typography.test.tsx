// @vitest-environment jsdom
// 中文：通用与外观正式设置区块展示字体偏好并提交给设置视图模型。
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import i18n from 'i18n';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SettingsUiControlSection } from '../SettingsUiControlSection';

afterEach(() => {
  cleanup();
  delete (window as Window & { queryLocalFonts?: unknown }).queryLocalFonts;
});
beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

it('正式通用与外观区块显示当前字体，选择系统字体后调用唯一保存动作', async () => {
  (window as Window & { queryLocalFonts?: unknown }).queryLocalFonts = async () => [
    { family: 'Avenir Next' },
  ];
  const onUiFontFamilyChange = vi.fn();
  const view = render(
    <SettingsUiControlSection
      overlayOpacity={85}
      alwaysOnTop={false}
      languagePreference="zh-CN"
      onOverlayOpacityChange={() => undefined}
      onToggleAlwaysOnTop={() => undefined}
      onLanguagePreferenceChange={() => undefined}
      uiFontFamily={null}
      onUiFontFamilyChange={onUiFontFamilyChange}
    />
  );

  fireEvent.click(view.getByRole('button', { name: /系统默认/ }));
  await waitFor(() => expect(view.getByRole('radio', { name: 'Avenir Next' })).toBeTruthy());
  fireEvent.click(view.getByRole('radio', { name: 'Avenir Next' }));

  expect(onUiFontFamilyChange).toHaveBeenCalledWith('Avenir Next');
});

it('在通用与外观里提供 90%–130% 滑块并提交所选比例', () => {
  const onUiFontScaleChange = vi.fn();
  const view = render(
    <SettingsUiControlSection
      overlayOpacity={85}
      alwaysOnTop={false}
      languagePreference="zh-CN"
      onOverlayOpacityChange={() => undefined}
      onToggleAlwaysOnTop={() => undefined}
      onLanguagePreferenceChange={() => undefined}
      uiFontScale={100}
      onUiFontScaleChange={onUiFontScaleChange}
    />
  );

  expect(view.getByText('界面字号')).toBeTruthy();
  expect(
    view.getByText('只调整界面文字比例；页面留白和控件间距不随比例放大。')
  ).toBeTruthy();
  const slider = view.getByRole('slider', { name: '界面字号比例' });
  expect(slider.getAttribute('min')).toBe('90');
  expect(slider.getAttribute('max')).toBe('130');
  expect(slider.getAttribute('step')).toBe('5');
  expect(view.getByTestId('font-scale-value').textContent).toBe('100%');
  fireEvent.change(slider, { target: { value: '115' } });
  expect(onUiFontScaleChange).toHaveBeenCalledWith(115);
});

it('界面语言为英文时使用英文显示字号选项', async () => {
  await i18n.changeLanguage('en');
  const view = render(
    <SettingsUiControlSection
      overlayOpacity={85}
      alwaysOnTop={false}
      languagePreference="en"
      onOverlayOpacityChange={() => undefined}
      onToggleAlwaysOnTop={() => undefined}
      onLanguagePreferenceChange={() => undefined}
      uiFontScale={100}
      onUiFontScaleChange={() => undefined}
    />
  );

  expect(view.getByText('Interface size')).toBeTruthy();
  expect(view.getByText(/Adjusts interface text only/)).toBeTruthy();
  expect(view.getByRole('slider', { name: 'Interface size scale' })).toBeTruthy();
});

it('用卡片承载外观与界面控制分组，不用横线分隔设置项', () => {
  const view = render(
    <SettingsUiControlSection
      overlayOpacity={85}
      alwaysOnTop={false}
      languagePreference="zh-CN"
      onOverlayOpacityChange={() => undefined}
      onToggleAlwaysOnTop={() => undefined}
      onLanguagePreferenceChange={() => undefined}
      themePreferences={{ mode: 'dark', accent: 'blue' }}
      onThemePreferencesChange={() => undefined}
      uiFontFamily={null}
      onUiFontFamilyChange={() => undefined}
      uiFontScale={100}
      onUiFontScaleChange={() => undefined}
    />
  );

  expect(view.getByRole('heading', { name: '外观' })).toBeTruthy();
  expect(view.getByTestId('settings-appearance-card')).toBeTruthy();
  expect(view.getByRole('heading', { name: '界面控制' })).toBeTruthy();
  expect(view.getByTestId('settings-ui-controls-card')).toBeTruthy();
  expect(
    view.container.querySelector('[aria-hidden="true"][class*="border-t"]')
  ).toBeNull();
});

it('字号不是默认值时显示恢复按钮并提交 100%', () => {
  const onUiFontScaleChange = vi.fn();
  const view = render(
    <SettingsUiControlSection
      overlayOpacity={85}
      alwaysOnTop={false}
      languagePreference="zh-CN"
      onOverlayOpacityChange={() => undefined}
      onToggleAlwaysOnTop={() => undefined}
      onLanguagePreferenceChange={() => undefined}
      uiFontScale={130}
      onUiFontScaleChange={onUiFontScaleChange}
    />
  );

  fireEvent.click(view.getByRole('button', { name: '恢复默认' }));

  expect(onUiFontScaleChange).toHaveBeenCalledWith(100);
});
