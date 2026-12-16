// @vitest-environment jsdom
import { act } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import { useSettingsStore } from '../../store/settings/useSettingsStore';
import { LanguageSyncGate } from '../LanguageSyncGate';

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
};

let originalLanguage = 'zh-CN';
let originalSettings: ReturnType<typeof useSettingsStore.getState>;

beforeEach(async () => {
  await useSettingsStore.persist.rehydrate();
  originalLanguage = i18n.language;
  originalSettings = useSettingsStore.getState();
  useSettingsStore.setState({ language: 'en' });
  await i18n.changeLanguage('zh-CN');
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  useSettingsStore.setState(originalSettings, true);
  await i18n.changeLanguage(originalLanguage);
});

describe('LanguageSyncGate', () => {
  it('waits for the saved language before mounting proxy-localized UI', async () => {
    const change = deferred<Awaited<ReturnType<typeof i18n.changeLanguage>>>();
    const changeLanguage = vi
      .spyOn(i18n, 'changeLanguage')
      .mockReturnValue(change.promise);

    render(
      <LanguageSyncGate>
        <span>Localized application</span>
      </LanguageSyncGate>
    );

    expect(changeLanguage).toHaveBeenCalledWith('en');
    expect(screen.queryByText('Localized application')).toBeNull();

    await act(async () => {
      change.resolve(i18n.getFixedT('en'));
      await change.promise;
    });

    expect(screen.getByText('Localized application')).toBeTruthy();
  });
});
