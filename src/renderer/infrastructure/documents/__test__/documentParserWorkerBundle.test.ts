// 中文：验证生产渲染器将文档解析 Worker 内联，避免 file:// 响应被 COEP 拦截。
import { resolve } from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import tsconfigPaths from 'vite-tsconfig-paths';

const projectRoot = process.cwd();
const workerEntry = resolve(
  projectRoot,
  'src/renderer/infrastructure/documents/createBrowserDocumentParser.ts'
);

describe('文档解析 Worker 生产构建', () => {
  it('不发出需要 file:// 响应头的独立解析 Worker 文件', async () => {
    const result = await build({
      configFile: false,
      root: projectRoot,
      plugins: [tsconfigPaths({ projects: [resolve(projectRoot, 'tsconfig.json')] })],
      resolve: {
        alias: {
          shared: resolve(projectRoot, 'src/shared'),
          lib: resolve(projectRoot, 'src/lib'),
          renderer: resolve(projectRoot, 'src/renderer'),
        },
      },
      worker: {
        format: 'es',
        plugins: () => [tsconfigPaths({ projects: [resolve(projectRoot, 'tsconfig.json')] })],
      },
      build: {
        write: false,
        emptyOutDir: false,
        minify: false,
        rollupOptions: { input: workerEntry },
      },
    });
    const outputs = (Array.isArray(result) ? result : [result]).flatMap(
      item => ('output' in item ? item.output : [])
    );

    const externalParserWorkerAssets = outputs
      .filter(
        output =>
          output.type === 'asset' &&
          /documentParser\.worker-[^/]+\.js$/.test(output.fileName)
      )
      .map(output => output.fileName);
    const externalPdfAssets = outputs
      .filter(
        output =>
          output.type === 'asset' &&
          /pdf\.worker-[^/]+\.mjs$/.test(output.fileName)
      )
      .map(output => output.fileName);
    const externalPdfChunks = outputs
      .filter(
        output => output.type === 'chunk' && /(?:^|\/)pdf-[^/]+\.js$/.test(output.fileName)
      )
      .map(output => output.fileName);
    expect(externalParserWorkerAssets).toEqual([]);
    expect(externalPdfAssets).toEqual([]);
    expect(externalPdfChunks).toEqual([]);
  });
});
