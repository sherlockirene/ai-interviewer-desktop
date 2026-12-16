import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('electron-vite', () => ({
  defineConfig: (config: unknown) => config,
  externalizeDepsPlugin: () => ({ name: 'externalize-deps' }),
}));

vi.mock('code-inspector-plugin', () => ({
  codeInspectorPlugin: () => ({ name: 'code-inspector' }),
}));

vi.mock('@tailwindcss/vite', () => ({ default: () => ({ name: 'tailwindcss' }) }));
vi.mock('@vitejs/plugin-react', () => ({ default: () => ({ name: 'react' }) }));
vi.mock('vite-tsconfig-paths', () => ({ default: () => ({ name: 'tsconfig-paths' }) }));

const injectPluginMock = vi.fn(() => ({ name: 'inject-process-env' }));
vi.mock('rollup-plugin-inject-process-env', () => ({ default: injectPluginMock }));

describe('electron.vite.config', () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    injectPluginMock.mockClear();
    process.env.API_BASE_URL = 'https://api.simpleloop.cn';
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it('defines API_BASE_URL for the preload process', async () => {
    const { default: config } = await import('../electron.vite.config');
    const preloadDefine = (config as any).preload.define;
    expect(preloadDefine['process.env.API_BASE_URL']).toBe(
      JSON.stringify('https://api.simpleloop.cn')
    );
  });

  it('includes ELECTRON_UPDATE_BASE_URL in main injectProcessEnvPlugin for ad-hoc DMG download', async () => {
    process.env.ELECTRON_UPDATE_BASE_URL = 'https://oss.example.com/releases/latest';
    const { default: config } = await import('../electron.vite.config');
    const injectCalls = injectPluginMock.mock.calls;
    const hasUpdateUrl = (injectCalls as unknown[][]).some(
      (call) =>
        typeof call[0] === 'object' &&
        call[0] !== null &&
        'ELECTRON_UPDATE_BASE_URL' in (call[0] as Record<string, unknown>)
    );
    expect(hasUpdateUrl).toBe(true);
  });

  it('defaults packaged updates to the official GitHub Release provider', async () => {
    const { default: config } = await import('../electron.vite.config');
    const injected = (injectPluginMock.mock.calls as unknown[][])
      .map(call => call[0] as Record<string, unknown>)
      .find(call => 'ELECTRON_UPDATE_PROVIDER' in call);

    expect(injected).toMatchObject({ ELECTRON_UPDATE_PROVIDER: 'github' });
    expect(config).toBeDefined();
  });

  it('prebundles document parser dependencies before the first import', async () => {
    const { default: config } = await import('../electron.vite.config');
    const include = (config as any).renderer.optimizeDeps.include as string[];

    expect(include).toContain('mammoth');
    expect(include).toContain('pdfjs-dist/legacy/build/pdf.mjs');
  });
});
