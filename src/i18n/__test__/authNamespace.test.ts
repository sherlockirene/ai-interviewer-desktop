import { describe, expect, it } from 'vitest';
import en from '../../locales/en/auth.json';

/** Ensure the anonymous account entry remains localized in English mode. */
describe('auth i18n namespace', () => {
  it('provides English copy for the signed-out account entry', () => {
    expect(en.session.entry.anonymous).toBe('Not signed in');
    expect(en.session.entry.loginHint).toBe(
      'Sign in to use platform services'
    );
  });
});
