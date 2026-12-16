import { describe, expect, it, vi } from 'vitest';
import { configureDevHttpCache } from '../devHttpCache';

describe('configureDevHttpCache', () => {
  it('disables the HTTP cache only in development', () => {
    const appendSwitch = vi.fn();
    configureDevHttpCache(true, appendSwitch);
    expect(appendSwitch).toHaveBeenCalledWith('disable-http-cache');
    appendSwitch.mockClear();
    configureDevHttpCache(false, appendSwitch);
    expect(appendSwitch).not.toHaveBeenCalled();
  });
});
