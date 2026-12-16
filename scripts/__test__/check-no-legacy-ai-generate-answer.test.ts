import { afterEach, describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('check-no-legacy-ai-generate-answer', () => {
  const TEST_FILE = path.join(
    process.cwd(),
    'src',
    'renderer',
    'features',
    'settings',
    'model',
    'fixture-legacy-ai-call.ts'
  );
  const SCRIPT = path.join(
    process.cwd(),
    'scripts',
    'check-no-legacy-ai-generate-answer.ts'
  );

  const cleanup = () => {
    if (fs.existsSync(TEST_FILE)) {
      fs.unlinkSync(TEST_FILE);
    }
  };

  afterEach(() => {
    cleanup();
  });

  it('fails when non-allowlisted files call aiApi.generateAnswer', () => {
    const content = `
export const test = async () => {
  const aiApi = window.App?.ai;
  return aiApi?.generateAnswer('Question?');
};
`;
    fs.mkdirSync(path.dirname(TEST_FILE), { recursive: true });
    fs.writeFileSync(TEST_FILE, content);

    try {
      execSync(`tsx ${SCRIPT}`, { encoding: 'utf-8', stdio: 'pipe' });
      throw new Error('expected guard script to fail');
    } catch (error: unknown) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      expect(stderr).toContain('[legacy-ai-generateAnswer-call]');
      expect(stderr).toContain('fixture-legacy-ai-call.ts');
    } finally {
      cleanup();
    }
  });
});
