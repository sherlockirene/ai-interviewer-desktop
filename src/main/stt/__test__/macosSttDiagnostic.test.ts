import { afterEach, describe, expect, it } from 'vitest';
import { isMacosSttDiagnosticEnabled } from 'shared/stt/macosSttDiagnostic';

const originalDiagnostic = process.env.MACOS_STT_DIAGNOSTIC;

describe('isMacosSttDiagnosticEnabled', () => {
  afterEach(() => {
    process.env.MACOS_STT_DIAGNOSTIC = originalDiagnostic;
  });

  it.each([
    [undefined, false],
    ['0', false],
    ['true', false],
    ['1', true],
  ])('enables diagnostics only for %s', (value, expected) => {
    process.env.MACOS_STT_DIAGNOSTIC = value;

    expect(isMacosSttDiagnosticEnabled()).toBe(expected);
  });
});
