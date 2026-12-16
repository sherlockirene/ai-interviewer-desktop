import { describe, expect, it } from 'vitest';

import { shouldInstallReactDevtools } from '../shouldInstallReactDevtools';

describe('shouldInstallReactDevtools', () => {
  it('installs the extension in ordinary development mode', () => {
    expect(
      shouldInstallReactDevtools({
        isDev: true,
        argv: ['面试舱'],
      })
    ).toBe(true);
  });

  it('skips the optional extension when the signed test app requests it', () => {
    expect(
      shouldInstallReactDevtools({
        isDev: true,
        argv: ['面试舱', '--skip-react-devtools-install'],
      })
    ).toBe(false);
  });

  it('does not install the extension in production mode', () => {
    expect(
      shouldInstallReactDevtools({
        isDev: false,
        argv: ['面试舱'],
      })
    ).toBe(false);
  });
});
