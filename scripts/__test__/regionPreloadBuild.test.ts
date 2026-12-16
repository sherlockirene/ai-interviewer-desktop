// 安全框选预加载不能依赖 sandbox 无法 require 的共享环境模块。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { externalizeDepsPlugin } from 'electron-vite';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

describe('sandboxed region preload build', () => {
  it('bundles the actual selector as a self-contained sandbox preload', async () => {
    const { default: tsconfigPaths } = await import('vite-tsconfig-paths');
    const built = await build({
      configFile: false,
      logLevel: 'silent',
      plugins: [
        tsconfigPaths({ projects: [resolve('tsconfig.json')] }),
        externalizeDepsPlugin(),
      ],
      build: {
        ssr: true,
        write: false,
        minify: false,
        rollupOptions: {
          input: {
            capture: resolve('src/preload/ocr/captureScreenshot.ts'),
            regionSelection: resolve(
              'src/preload/screenshot/regionSelectionPreload.ts'
            ),
          },
          output: { format: 'cjs', entryFileNames: '[name].js' },
        },
      },
    });
    const outputs = (Array.isArray(built) ? built : [built]).flatMap(result =>
      'output' in result ? result.output : []
    );
    const entry = outputs.find(
      output =>
        output.type === 'chunk' && output.fileName === 'regionSelection.js'
    );
    if (!entry || entry.type !== 'chunk')
      throw new Error('region_entry_missing');
    const calls: unknown[][] = [];
    let api:
      | {
          snapshot(): Promise<void>;
          select(rect: unknown): Promise<void>;
          cancel(): Promise<void>;
        }
      | undefined;
    runInNewContext(entry.code, {
      require: (name: string) => {
        if (name !== 'electron')
          throw new Error(`sandbox_require_unsupported:${name}`);
        return {
          contextBridge: {
            exposeInMainWorld: (_key: string, value: typeof api) => {
              api = value;
            },
          },
          ipcRenderer: {
            invoke: (...args: unknown[]) => {
              calls.push(args);
              return Promise.resolve();
            },
          },
        };
      },
    });
    expect(api).toBeDefined();
    await api!.snapshot();
    await api!.select({ x: 1, y: 2, width: 3, height: 4 });
    await api!.cancel();
    expect(calls.map(call => call[0])).toEqual([
      'region-capture:snapshot',
      'region-capture:select',
      'region-capture:cancel',
    ]);
  });
  it('uses static API configuration rather than injecting a shared process shim', () => {
    const config = readFileSync('electron.vite.config.ts', 'utf8');
    const preload = config.slice(
      config.indexOf('  preload: {'),
      config.indexOf('  renderer: {')
    );
    expect(preload).not.toContain('injectProcessEnvPlugin(');
    expect(preload).toContain("'process.env.API_BASE_URL': JSON.stringify(");
    expect(preload).toContain('regionSelectionPreload.ts');
  });
});
