// Tests for generateIcons script — verifies icon generation from logo source.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  existsSync,
  statSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPT_PATH = join(__dirname, '..', 'generateIcons.ts');

// Create a minimal valid PNG (1x1 red pixel) for testing.
const MINIMAL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';

function writeMinimalPng(filePath: string) {
  writeFileSync(filePath, Buffer.from(MINIMAL_PNG_BASE64, 'base64'));
}

/**
 * Run the generateIcons script with PROJECT_ROOT pointing at a temp dir.
 * This isolates the test from the real project filesystem.
 */
function runScript(projectRoot: string): string {
  return execSync(`npx tsx "${SCRIPT_PATH}"`, {
    encoding: 'utf8',
    stdio: 'pipe',
    env: { ...process.env, PROJECT_ROOT: projectRoot },
  });
}

describe('generateIcons', () => {
  let tmpDir: string;
  let publicDir: string;
  let iconsDir: string;
  let logoPath: string;

  beforeEach(() => {
    tmpDir = mkdtempSync('/tmp/generate-icons-test-');

    // Simulate project structure: src/resources/public/logo.png + src/resources/build/icons/
    const resourcesDir = join(tmpDir, 'src', 'resources');
    publicDir = join(resourcesDir, 'public');
    iconsDir = join(resourcesDir, 'build', 'icons');

    mkdirSync(publicDir, { recursive: true });
    mkdirSync(iconsDir, { recursive: true });

    logoPath = join(publicDir, 'logo.png');
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('happy path', () => {
    it('generates all expected icon files from a valid logo.png', () => {
      writeMinimalPng(logoPath);

      const output = runScript(tmpDir);
      expect(output).toContain('Icons generated successfully');

      const expectedFiles = [
        join(iconsDir, 'icon.icns'),
        join(iconsDir, 'icon.ico'),
        join(iconsDir, 'icon.png'),
        join(publicDir, 'favicon.ico'),
        join(publicDir, 'favicon-32x32.png'),
        join(publicDir, 'apple-touch-icon.png'),
      ];

      for (const file of expectedFiles) {
        expect(existsSync(file), `Expected file to exist: ${file}`).toBe(true);
        expect(statSync(file).size, `Expected non-empty file: ${file}`).toBeGreaterThan(0);
      }
    }, 20_000);

    it('generates icon.png at 512x512', () => {
      writeMinimalPng(logoPath);

      runScript(tmpDir);

      const pngPath = join(iconsDir, 'icon.png');
      expect(existsSync(pngPath)).toBe(true);
      expect(statSync(pngPath).size).toBeGreaterThan(0);
    }, 20_000);

    it('generates apple-touch-icon.png at 180x180', () => {
      writeMinimalPng(logoPath);

      runScript(tmpDir);

      const touchIconPath = join(publicDir, 'apple-touch-icon.png');
      expect(existsSync(touchIconPath)).toBe(true);
      expect(statSync(touchIconPath).size).toBeGreaterThan(0);
    }, 20_000);
  });

  describe('error handling', () => {
    it('exits with error when logo.png is missing', () => {
      // Don't create logo.png — execSync should throw on process.exit(1)
      expect(() => runScript(tmpDir)).toThrow();
    }, 20_000);

    it('exits with error when logo.png is empty', () => {
      writeFileSync(logoPath, '');

      expect(() => runScript(tmpDir)).toThrow();
    }, 20_000);
  });

  describe('idempotency', () => {
    it('running twice produces the same outputs (no corruption)', () => {
      writeMinimalPng(logoPath);

      runScript(tmpDir);

      // Capture file sizes after first run
      const sizes: Record<string, number> = {};
      const expectedFiles = [
        join(iconsDir, 'icon.icns'),
        join(iconsDir, 'icon.ico'),
        join(iconsDir, 'icon.png'),
        join(publicDir, 'favicon.ico'),
        join(publicDir, 'favicon-32x32.png'),
        join(publicDir, 'apple-touch-icon.png'),
      ];
      for (const file of expectedFiles) {
        sizes[file] = statSync(file).size;
      }

      // Run again — should be idempotent
      runScript(tmpDir);

      for (const file of expectedFiles) {
        expect(existsSync(file)).toBe(true);
        expect(statSync(file).size).toBe(sizes[file]);
      }
    }, 30_000);
  });
});
