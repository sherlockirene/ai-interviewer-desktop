// 开发入口 Qdrant 契约测试，确保普通与 macOS STT 启动复用同一预检计划。

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const readScript = (
  /** 相对项目根目录的开发入口路径。 */ relativePath: string
): string => readFileSync(join(process.cwd(), relativePath), 'utf8');

describe('development Qdrant startup contract', () => {
  for (const scriptPath of ['scripts/run-dev.ts', 'scripts/run-dev-macos-stt.ts']) {
    it(`${scriptPath} executes shared setup commands serially`, () => {
      const source = readScript(scriptPath);

      expect(source).toContain('projectRoot: cwd');
      expect(source).toContain('for (const setupCommand of plan.setupCommands)');
      expect(source).toContain(
        'await runCommand(setupCommand.command, setupCommand.args, launchEnv)'
      );
    });
  }
});
