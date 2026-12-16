// @vitest-environment jsdom
// 中文：按钮锁定来自正式表单，不依赖浮层引擎是否更新组件回调。
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsTourTooltip, type SettingsTourTooltipProps } from '../SettingsTourTooltip';

afterEach(() => { cleanup(); document.body.innerHTML = ''; });
it('直接反映正式表单验证状态，失败后按钮重新可用', async () => {
  const form = document.createElement('fieldset');
  form.dataset.testid = 'byok-add-form';
  document.body.append(form);
  /** 中文：仅提供浮层引擎的展示及按钮契约，表单状态始终来自实际 DOM。 */
  const props = {
    step: { target: '[data-testid="byok-add-submit"]', content: '验证并保存' },
    index: 2, isLastStep: false, size: 6, totalSteps: 6,
    isLoginStep: false, isAuthenticated: false,
    backProps: {}, closeProps: {}, primaryProps: {}, skipProps: {}, tooltipProps: {},
    controls: {}, onPrev: vi.fn(), onConfirmSkip: vi.fn(), onConfirmBack: vi.fn(),
  } as unknown as SettingsTourTooltipProps;
  render(<SettingsTourTooltip {...props} />);
  expect(screen.getByTestId('tour-next-button').closest('[data-settings-tour-tooltip]')).not.toBeNull();
  act(() => { form.disabled = true; });
  for (const id of ['tour-next-button', 'tour-back-button', 'tour-skip-button']) {
    await waitFor(() => expect((screen.getByTestId(id) as HTMLButtonElement).disabled).toBe(true));
  }
  act(() => { form.disabled = false; });
  await waitFor(() => expect((screen.getByTestId('tour-next-button') as HTMLButtonElement).disabled).toBe(false));
});
