import { afterEach, describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('check-no-legacy-interview-context-cards', () => {
  const TEST_FILE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'features',
    'settings',
    'model',
    'fixture-legacy-context-card-import.ts'
  );
  const SCRIPT = path.join(
    process.cwd(),
    'scripts',
    'check-no-legacy-interview-context-cards.ts'
  );

  const cleanup = () => {
    if (fs.existsSync(TEST_FILE)) {
      fs.unlinkSync(TEST_FILE);
    }
  };

  afterEach(() => {
    cleanup();
  });

  it('fails when a file imports removed StructuredResumeView', () => {
    const content = `
import { StructuredResumeView } from 'renderer/features/interview/ui/interviewContext/StructuredResumeView';

export const renderLegacyCard = () => StructuredResumeView;
`;
    fs.mkdirSync(path.dirname(TEST_FILE), { recursive: true });
    fs.writeFileSync(TEST_FILE, content);

    try {
      execSync(`tsx ${SCRIPT}`, { encoding: 'utf-8', stdio: 'pipe' });
      throw new Error('expected guard script to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('legacy-interview-context-cards');
      expect(stderr).toContain('fixture-legacy-context-card-import.ts');
    } finally {
      cleanup();
    }
  });
});
