// Tests for release environment validation script.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';

const SCRIPT_PATH = path.join(
  process.cwd(),
  'scripts',
  'check-release-env.mjs'
);

const REQUIRED_ENV = {
  CSC_LINK: 'file:///tmp/cert.p12',
  CSC_KEY_PASSWORD: 'password',
  APPLE_ID: 'dev@example.com',
  APPLE_APP_SPECIFIC_PASSWORD: 'app-password',
  APPLE_TEAM_ID: 'TEAM123456',
  ELECTRON_UPDATE_BASE_URL: 'http://127.0.0.1:5500',
};

describe('check-release-env', () => {
  it('fails when update base url is missing', () => {
    try {
      execFileSync('node', [SCRIPT_PATH], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          ...REQUIRED_ENV,
          ELECTRON_UPDATE_BASE_URL: '',
        },
        encoding: 'utf8',
        stdio: 'pipe',
      });
      throw new Error('expected env check to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('ELECTRON_UPDATE_BASE_URL');
    }
  });

  it('passes when all required variables are present', () => {
    const output = execFileSync('node', [SCRIPT_PATH], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        ...REQUIRED_ENV,
      },
      encoding: 'utf8',
      stdio: 'pipe',
    });

    expect(output).toContain('release env check passed');
  });
});
