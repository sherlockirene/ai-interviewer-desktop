// The legacy local publisher must remain disabled in favor of tag CI only.
import { describe, expect, it, vi } from 'vitest';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { execFileSync } = vi.hoisted(() => ({ execFileSync: vi.fn() }));
vi.mock('node:child_process', () => ({ execFileSync }));

const scriptPath = join(process.cwd(), 'scripts/publishToGithub.mjs');
const version = JSON.parse(
  readFileSync(join(process.cwd(), 'package.json'), 'utf8')
).version as string;
let fixtureRoot = '';
let cwdSpy: ReturnType<typeof vi.spyOn>;

const runLegacyPublisher = async () => {
  const url = pathToFileURL(scriptPath);
  url.searchParams.set('test', String(Date.now()));
  return import(url.href);
};

describe('legacy GitHub publisher', () => {
  it('refuses to publish locally and never invokes gh', async () => {
    execFileSync.mockClear();
    fixtureRoot = mkdtempSync(join(tmpdir(), 'legacy-release-publisher-'));
    const directory = join(fixtureRoot, 'dist', `v${version}`);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(fixtureRoot, 'package.json'), JSON.stringify({ version }));
    writeFileSync(join(directory, 'package.dmg'), 'test');
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(fixtureRoot);
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const originalExitCode = process.exitCode;
    try {
      vi.resetModules();
      await runLegacyPublisher();

      expect(stderr).toHaveBeenCalledWith(
        'release_legacy_publisher_disabled\n'
      );
      expect(process.exitCode).toBe(1);
      expect(execFileSync).not.toHaveBeenCalled();
    } finally {
      process.exitCode = originalExitCode;
      stderr.mockRestore();
      cwdSpy.mockRestore();
      rmSync(fixtureRoot, { recursive: true, force: true });
      fixtureRoot = '';
    }
  });
});
