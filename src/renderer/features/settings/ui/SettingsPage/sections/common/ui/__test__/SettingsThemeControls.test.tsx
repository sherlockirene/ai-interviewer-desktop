// @vitest-environment jsdom
// 真实设置区块的外观选择保留业务意图，避免滑块误表达明暗递进。
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsUiControlSection } from '../SettingsUiControlSection';

afterEach(cleanup);
it('外观与主题色分别提交完整偏好，保留另一个维度', () => {
  const onThemePreferencesChange = vi.fn();
  const view = render(<SettingsUiControlSection
    overlayOpacity={85} alwaysOnTop={false} languagePreference="en"
    onOverlayOpacityChange={() => {}} onToggleAlwaysOnTop={() => {}}
    onLanguagePreferenceChange={() => {}}
    themePreferences={{ mode: 'system', accent: 'violet' }}
    onThemePreferencesChange={onThemePreferencesChange}
  />);
  fireEvent.click(view.getByRole('radio', { name: 'Light' }));
  expect(onThemePreferencesChange).toHaveBeenLastCalledWith({ mode: 'light', accent: 'violet' });
  fireEvent.click(view.getByRole('radio', { name: 'Blue' }));
  expect(onThemePreferencesChange).toHaveBeenLastCalledWith({ mode: 'system', accent: 'blue' });
  expect((view.getByRole('radio', { name: 'System' }) as HTMLInputElement).checked).toBe(true);
});
