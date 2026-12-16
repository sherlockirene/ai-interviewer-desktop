// @vitest-environment jsdom
// 中文：设置分组与开关沿用真实持久化动作。
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { CapabilityFallbackSettings } from '../CapabilityFallbackSettings';

it('在设置分组内切换自动切换，并写入设置状态', () => {
  useSettingsStore.setState({ capabilityFallbackEnabled: true, capabilityFallbackCloudAllowed: true });
  const { container } = render(<CapabilityFallbackSettings />);
  expect(container.querySelector('[data-settings-module-card="capability-fallback"]')).toBeTruthy();
  const toggle = screen.getAllByRole('checkbox')[0];
  fireEvent.click(toggle);
  expect(useSettingsStore.getState().capabilityFallbackEnabled).toBe(false);
});
