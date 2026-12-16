// Structural guardrails for the single AuthorizationCenter boundary.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const srcRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const readSource = (relativePath: string): string =>
  readFileSync(resolve(srcRoot, relativePath), 'utf8');

describe('authorization boundary structure', () => {
  it('不再保留旧权限桥文件或旧权限 IPC 调用点', () => {
    expect(
      existsSync(resolve(srcRoot, 'preload/permissions/permissionsAPI.ts'))
    ).toBe(false);
    expect(
      existsSync(resolve(srcRoot, 'preload/permissions/__test__/permissionsAPI.test.ts'))
    ).toBe(false);
    expect(
      existsSync(resolve(srcRoot, 'main/permissions/registerPermissionsIpc.ts'))
    ).toBe(false);
    expect(
      existsSync(resolve(srcRoot, 'main/permissions/__test__/registerPermissionsIpc.test.ts'))
    ).toBe(false);
    expect(existsSync(resolve(srcRoot, 'shared/permissions/ipc.ts'))).toBe(
      false
    );

    expect(readSource('preload/api.ts')).not.toContain('createPermissionsAPI');
    expect(readSource('main/index.ts')).not.toContain(
      'registerPermissionsIpc'
    );
    expect(readSource('renderer/features/interview/container/page/mainNotificationHandlers.ts')).not.toContain(
      'window.App.permissions.openExternal'
    );
  });
});
