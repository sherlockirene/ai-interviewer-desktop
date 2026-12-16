import { describe, expect, it } from 'vitest';
import { resolveGithubCliPath } from '../githubCliPath';

describe('GitHub CLI executable path', () => {
  it('uses a fixed Homebrew install path on macOS without searching PATH', () => {
    const path = resolveGithubCliPath('darwin', {}, value =>
      value === '/usr/local/bin/gh'
    );
    expect(path).toBe('/usr/local/bin/gh');
  });

  it('uses the standard system install path on Linux', () => {
    const path = resolveGithubCliPath('linux', {}, value =>
      value === '/usr/bin/gh'
    );
    expect(path).toBe('/usr/bin/gh');
  });

  it('uses standard install paths on Windows', () => {
    const path = resolveGithubCliPath(
      'win32',
      {
        ProgramFiles: 'C:\\Program Files',
        LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local',
      },
      value => value === 'C:\\Users\\dev\\AppData\\Local\\Programs\\GitHub CLI\\gh.exe'
    );
    expect(path).toBe(
      'C:\\Users\\dev\\AppData\\Local\\Programs\\GitHub CLI\\gh.exe'
    );
  });

  it('fails with a stable error when GitHub CLI is not installed in a known location', () => {
    expect(() => resolveGithubCliPath('linux', {}, () => false)).toThrow(
      'github_release_cli_not_found'
    );
  });
});
