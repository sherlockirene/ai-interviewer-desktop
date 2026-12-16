// 默认开发与 macOS Speech 开发入口的职责边界测试。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

describe('run-dev macOS host contract', () => {
  it('keeps pnpm dev on the fast electron-vite workflow', () => {
    const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
      scripts: Record<string, string>;
    };
    const source = readFileSync(resolve('scripts/run-dev.ts'), 'utf8');

    expect(packageJson.scripts.predev).toBe(
      'run-s clean:dev generate-icons generate:provider-registry sync:local-stt-assets sync:local-tts-assets'
    );
    expect(packageJson.scripts.dev).toBe('tsx ./scripts/run-dev.ts');
    expect(source).toContain(
      "import { stopExistingDevApps } from './stopExistingDevApps';"
    );
    expect(source).toContain('await stopExistingDevApps(cwd);');
    expect(source).toContain("['exec', 'electron-vite', 'dev', '--watch']");
  });

  it('assigns signed App packaging and terminal logs to dev:macos-stt', () => {
    const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
      scripts: Record<string, string>;
    };
    const source = readFileSync(
      resolve('scripts/run-dev-macos-stt.ts'),
      'utf8'
    );

    expect(packageJson.scripts['predev:macos-stt']).toContain(
      'package:prod:mac:adhoc:resign'
    );
    expect(packageJson.scripts['predev:macos-stt']).toContain(
      'MACOS_STABLE_ADHOC_SIGNING=1'
    );
    expect(packageJson.scripts['dev:macos-stt']).toBe(
      'cross-env MACOS_STABLE_ADHOC_SIGNING=1 tsx ./scripts/run-dev-macos-stt.ts'
    );
    expect(packageJson.scripts['dev:stt']).toContain('dev:macos-stt');
    expect(source).toContain('packagedPlan.launchCommand');
    expect(source).toContain("spawn('tail'");
    expect(source).toContain('startRendererDevServer');
    expect(source).toContain('rendererDevServerArgs');
    expect(source).toContain('ELECTRON_RENDERER_URL');
    expect(source).toContain('findRunningAppPaths');
    expect(source).toContain('另一个同产品 Electron 实例');
  });

  it('builds the signed development preload with development-only providers', () => {
    const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
      scripts: Record<string, string>;
    };
    const config = readFileSync(resolve('electron.vite.config.ts'), 'utf8');
    const macosSttSetup = packageJson.scripts['predev:macos-stt'];

    expect(macosSttSetup).toContain('PRELOAD_NODE_ENV=development');
    expect(macosSttSetup).toContain('ENABLE_DEV_STT_MOCK=1');
    expect(config).toContain('process.env.PRELOAD_NODE_ENV ??');
    expect(config).toContain('process.env.NODE_ENV ??');
  });
});
