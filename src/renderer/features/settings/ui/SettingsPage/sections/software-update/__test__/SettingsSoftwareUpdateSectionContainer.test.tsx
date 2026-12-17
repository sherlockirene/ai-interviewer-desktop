// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from 'i18n';
import type { UpdateState, UpdateSource } from 'shared/update/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsSoftwareUpdateSectionContainer } from '../SettingsSoftwareUpdateSectionContainer';

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'App');
});

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

describe('SettingsSoftwareUpdateSectionContainer', () => {
  it('connects source selection, update state, checking, download and install to preload', async () => {
    let stateListener: ((state: UpdateState) => void) | undefined;
    const updateApi = {
      getState: vi.fn().mockResolvedValue({
        status: 'idle',
        currentVersion: '0.2.21',
      } satisfies UpdateState),
      getSource: vi.fn().mockResolvedValue('github' satisfies UpdateSource),
      setSource: vi.fn((source: UpdateSource) => Promise.resolve(source)),
      checkForUpdates: vi.fn().mockResolvedValue(undefined),
      installUpdate: vi.fn().mockResolvedValue(true),
      onStateChange: vi.fn((listener: (state: UpdateState) => void) => {
        stateListener = listener;
        return vi.fn();
      }),
    };
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { update: updateApi },
    });
    render(<SettingsSoftwareUpdateSectionContainer />);

    await waitFor(() => expect(updateApi.getSource).toHaveBeenCalledOnce());
    expect(
      screen.getByTestId('settings-software-update-source-github').getAttribute(
        'aria-pressed'
      )
    ).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: '检查更新' }));
    await waitFor(() => expect(updateApi.checkForUpdates).toHaveBeenCalledOnce());
    expect(updateApi.setSource).toHaveBeenCalledWith('github');

    act(() => {
      stateListener?.({
        status: 'available',
        version: '0.2.22',
        currentVersion: '0.2.21',
      });
    });
    expect(screen.getByTestId('settings-software-update-update-version').textContent).toContain('v0.2.22');

    fireEvent.click(screen.getByTestId('settings-software-update-source-oss'));
    await waitFor(() => expect(updateApi.setSource).toHaveBeenLastCalledWith('oss'));
    await waitFor(() => expect(updateApi.checkForUpdates).toHaveBeenCalledTimes(2));

    act(() => {
      stateListener?.({
        status: 'upToDate',
        currentVersion: '0.2.21',
      });
    });
    expect(screen.getByRole('status').textContent).toContain('已是最新版本');

    act(() => {
      stateListener?.({
        status: 'available',
        version: '0.2.22',
        currentVersion: '0.2.21',
      });
    });
    fireEvent.click(screen.getByRole('button', { name: '下载更新' }));
    expect(updateApi.installUpdate).toHaveBeenCalledOnce();
  });
});
