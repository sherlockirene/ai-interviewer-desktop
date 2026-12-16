import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = join(__dirname, '../../../..');

const readSource = (relativePath: string): string =>
  readFileSync(join(repoRoot, relativePath), 'utf8');

describe('桌面来源能力边界结构守卫', () => {
  it('屏幕探针不再保留未使用的来源枚举 IPC 组装入口', () => {
    const mainIndex = readSource('src/main/index.ts');

    expect(mainIndex).not.toContain('registerDesktopCaptureIpc');
    expect(
      existsSync(join(repoRoot, 'src/main/audio/registerDesktopCaptureIpc.ts'))
    ).toBe(false);
    expect(
      existsSync(join(repoRoot, 'src/preload/audio/desktopCaptureSource.ts'))
    ).toBe(false);
    expect(existsSync(join(repoRoot, 'src/shared/audio/ipc.ts'))).toBe(false);
  });
});
