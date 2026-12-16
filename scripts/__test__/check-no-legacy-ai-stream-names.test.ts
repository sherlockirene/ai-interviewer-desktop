import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const SCRIPT = path.join(ROOT, 'scripts', 'check-no-legacy-ai-stream-names.ts');
const FIXTURE_DIR = path.join(ROOT, 'src', 'renderer', 'features', 'settings', 'model');

/** 中文：执行流式命名守门脚本并返回失败输出。 */
const runGuard = (
  /** 中文：要写入扫描目录的临时夹具文件名。 */
  fixtureName: string,
  /** 中文：临时夹具中的模拟源码。 */
  content: string
) => {
  const fixturePath = path.join(FIXTURE_DIR, fixtureName);
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  fs.writeFileSync(fixturePath, content);
  try {
    execSync(`tsx ${SCRIPT}`, { encoding: 'utf8', stdio: 'pipe' });
    return { failed: false, stderr: '' };
  } catch (error: unknown) {
    return {
      failed: true,
      stderr: (error as { stderr?: string }).stderr ?? '',
    };
  } finally {
    if (fs.existsSync(fixturePath)) {
      fs.unlinkSync(fixturePath);
    }
  }
};

describe('check-no-legacy-ai-stream-names', () => {
  afterEach(() => {
    const fixturePath = path.join(
      FIXTURE_DIR,
      'fixture-current-legacy-ai-stream.ts'
    );
    if (fs.existsSync(fixturePath)) {
      fs.unlinkSync(fixturePath);
    }
  });

  it('禁止重新引入 executeAiTaskAsStream 旧传输入口', () => {
    const result = runGuard(
      'fixture-current-legacy-ai-stream.ts',
      `
export const callLegacy = (api: { executeAiTaskAsStream: () => unknown }) =>
  api.executeAiTaskAsStream();
`
    );

    expect(result.failed).toBe(true);
    expect(result.stderr).toContain('legacy-ai-stream-name');
    expect(result.stderr).toContain('fixture-current-legacy-ai-stream.ts');
  });
});
