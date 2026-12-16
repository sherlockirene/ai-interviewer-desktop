// 中文：验证 Windows 路径下生成器可读取 TTS 音色目录。
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Provider registry generation', () => {
  it.runIf(process.platform === 'win32')(
    'accepts a TTS voice catalog on Windows paths', () => {
      const temporaryRoot = mkdtempSync(
        join(tmpdir(), 'provider-registry-windows-')
      );
      const providersDirectory = join(temporaryRoot, 'providers');
      const aliyunDirectory = join(providersDirectory, 'aliyun');
      const outputFile = join(temporaryRoot, 'registry.ts');

      try {
        mkdirSync(aliyunDirectory, { recursive: true });
        cpSync(
          resolve('src/lib/ai/providers/aliyun/manifest.yaml'),
          join(aliyunDirectory, 'manifest.yaml')
        );
        cpSync(
          resolve('src/lib/ai/providers/aliyun/voices.yaml'),
          join(aliyunDirectory, 'voices.yaml')
        );

        const result = spawnSync(
          process.execPath,
          [
            resolve('node_modules/tsx/dist/cli.mjs'),
            resolve('scripts/generateProviderRegistry.ts'),
          ],
          {
            cwd: process.cwd(),
            encoding: 'utf8',
            env: {
              ...process.env,
              PROVIDERS_DIR: providersDirectory,
              OUTPUT_FILE: outputFile,
            },
          }
        );

        expect(result.status, result.stderr).toBe(0);
        expect(existsSync(outputFile)).toBe(true);
      } finally {
        rmSync(temporaryRoot, { recursive: true, force: true });
      }
    }
  );
});
