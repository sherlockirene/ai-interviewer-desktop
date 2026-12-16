import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetMissingKeyWarnForTest,
  warnMissingKeyOnce,
} from '../missingKeyWarn';

describe('warnMissingKeyOnce', () => {
  beforeEach(() => {
    __resetMissingKeyWarnForTest();
  });

  it('logs one time for the same missing key', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warnMissingKeyOnce(true, 'settings', 'page.providerSettings.available');
    warnMissingKeyOnce(true, 'settings', 'page.providerSettings.available');
    expect(warnSpy).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });

  it('does not log outside dev mode', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warnMissingKeyOnce(false, 'settings', 'page.providerSettings.available');
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
