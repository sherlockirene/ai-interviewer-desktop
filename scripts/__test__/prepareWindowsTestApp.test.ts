// Windows 干净打包目录必须携带依赖补丁与匹配生产 manifest 的锁文件。
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';

describe('Windows production dependency preparation', () => {
  it('copies declared patches and preserves locked production versions', async () => {
    const module = await import('../prepareWindowsTestApp').catch(() => null);
    expect(module).not.toBeNull(); if (!module) return;
    const root = await mkdtemp(join(tmpdir(), 'windows-app-deps-'));
    try {
      const appDirectory = join(root, 'node_modules', '.dev');
      await mkdir(appDirectory, { recursive: true });
      await mkdir(join(root, 'patches'));
      const manifest = { dependencies: { zrender: '6.1.0' }, pnpm: { patchedDependencies: { 'zrender@6.1.0': 'patches/zrender.patch' } } };
      await writeFile(join(appDirectory, 'package.json'), JSON.stringify(manifest));
      await writeFile(join(root, 'patches/zrender.patch'), 'exact patch bytes\n');
      const lock = { lockfileVersion: '9.0', importers: { '.': {
        dependencies: { zrender: { specifier: '6.1.0', version: '6.1.0(patch_hash=abc)' } },
        devDependencies: { vitest: { specifier: '^3', version: '3.2.4' } },
      } }, snapshots: { 'zrender@6.1.0(patch_hash=abc)': {} } };
      const original = stringify(lock);
      await writeFile(join(root, 'pnpm-lock.yaml'), original);
      await module.prepareWindowsTestApp({ projectRoot: root, appDirectory });
      expect(await readFile(join(appDirectory, 'patches/zrender.patch'), 'utf8')).toBe('exact patch bytes\n');
      const prepared = parse(await readFile(join(appDirectory, 'pnpm-lock.yaml'), 'utf8'));
      expect(prepared.importers['.'].devDependencies).toBeUndefined();
      expect(prepared.importers['.'].dependencies).toEqual(lock.importers['.'].dependencies);
      expect(prepared.snapshots).toEqual(lock.snapshots);
      expect(await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')).toBe(original);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
});
