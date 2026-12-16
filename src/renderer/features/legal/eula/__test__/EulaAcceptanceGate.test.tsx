// @vitest-environment jsdom
// 首次启动许可确认门禁的持久化与退出行为测试。
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';

import { EULA_VERSION } from '../eulaAcceptance';
import { EulaAcceptanceGate } from '../EulaAcceptanceGate';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import i18n from 'i18n';

const closeWindow = vi.fn();

const renderGate = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <EulaAcceptanceGate>
        <div data-testid="application-content">应用主界面</div>
      </EulaAcceptanceGate>
    </I18nextProvider>
  );

describe('EulaAcceptanceGate', () => {
  beforeEach(async () => {
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { window: { close: closeWindow } },
    });
    await useSettingsStore.persist.clearStorage();
    useSettingsStore.setState({ acceptedEulaVersion: null });
    await useSettingsStore.persist.rehydrate();
  });

  afterEach(() => {
    cleanup();
    closeWindow.mockReset();
    Reflect.deleteProperty(window, 'App');
  });

  it('首次启动时阻止进入主界面，必须勾选同意后才继续', async () => {
    renderGate();

    expect(await screen.findByTestId('eula-acceptance-dialog')).toBeTruthy();
    expect(screen.queryByTestId('application-content')).toBeNull();

    const acceptButton = screen.getByTestId('eula-accept-button') as HTMLButtonElement;
    expect(acceptButton.disabled).toBe(true);

    fireEvent.click(screen.getByTestId('eula-consent-checkbox'));
    expect(acceptButton.disabled).toBe(false);

    await act(async () => {
      fireEvent.click(acceptButton);
    });

    expect(screen.getByTestId('application-content')).toBeTruthy();
    expect(screen.queryByTestId('eula-acceptance-dialog')).toBeNull();
    expect(useSettingsStore.getState().acceptedEulaVersion).toBe(EULA_VERSION);
  });

  it('已同意当前版本后不再显示门禁', () => {
    useSettingsStore.setState({ acceptedEulaVersion: EULA_VERSION });

    renderGate();

    expect(screen.getByTestId('application-content')).toBeTruthy();
    expect(screen.queryByTestId('eula-acceptance-dialog')).toBeNull();
  });

  it('协议版本更新后重新要求确认', async () => {
    useSettingsStore.setState({ acceptedEulaVersion: '0.9' });

    renderGate();

    expect(await screen.findByTestId('eula-acceptance-dialog')).toBeTruthy();
    expect(screen.queryByTestId('application-content')).toBeNull();
  });

  it('拒绝前不能通过 Escape 或点击遮罩绕过许可门禁', async () => {
    renderGate();

    const dialog = await screen.findByTestId('eula-acceptance-dialog');
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.mouseDown(dialog);

    expect(screen.getByTestId('eula-acceptance-dialog')).toBeTruthy();
    expect(screen.queryByTestId('application-content')).toBeNull();
  });

  it('拒绝协议时关闭应用且不挂载主界面', async () => {
    renderGate();

    fireEvent.click(await screen.findByTestId('eula-decline-button'));

    expect(closeWindow).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('application-content')).toBeNull();
  });
});
