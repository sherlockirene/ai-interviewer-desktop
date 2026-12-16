import { afterEach, describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('check-no-legacy-display-paths', () => {
  const TEST_FILE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'features',
    'settings',
    'model',
    'fixture-legacy-display-import.ts'
  );
  const SCRIPT = path.join(
    process.cwd(),
    'scripts',
    'check-no-legacy-display-paths.ts'
  );

  const cleanup = () => {
    if (fs.existsSync(TEST_FILE)) {
      fs.unlinkSync(TEST_FILE);
    }
  };

  afterEach(() => {
    cleanup();
  });

  it('fails when a non-allowlisted file imports deprecated MarkdownContent', () => {
    const content = `
import { MarkdownContent } from 'renderer/features/interview/ui/answerArea/MarkdownContent';

export const renderLegacy = () => MarkdownContent;
`;
    fs.mkdirSync(path.dirname(TEST_FILE), { recursive: true });
    fs.writeFileSync(TEST_FILE, content);

    try {
      execSync(`tsx ${SCRIPT}`, { encoding: 'utf-8', stdio: 'pipe' });
      throw new Error('expected guard script to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('legacy-display-path');
      expect(stderr).toContain('fixture-legacy-display-import.ts');
    } finally {
      cleanup();
    }
  });
});
