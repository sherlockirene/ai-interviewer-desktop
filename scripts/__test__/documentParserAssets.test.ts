// 中文：使用临时资源目录验证生产打包和开发映射，不依赖网络。
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { documentParserAssets } from '../documentParserAssets';

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

const fixture = async () => {
  const root = await mkdtemp(join(tmpdir(), 'document-parser-assets-'));
  roots.push(root);
  for (const [directory, file] of [['cmaps', 'UniGB.bcmap'], ['standard_fonts', 'font.pfb'], ['wasm', 'decoder.wasm']]) {
    await mkdir(join(root, directory));
    await writeFile(join(root, directory, file), `${directory}-offline`);
  }
  return root;
};

describe('PDF 解析离线资源', () => {
  it('生产构建逐文件emit本地cmap、标准字体和wasm，保留目录', async () => {
    const root = await fixture();
    const plugin = documentParserAssets({ pdfjsRoot: root });
    const emitFile = vi.fn();
    await plugin.generateBundle.call({ emitFile });
    expect(emitFile.mock.calls.map(([asset]) => asset.fileName).sort()).toEqual([
      'document-parser-assets/cmaps/UniGB.bcmap',
      'document-parser-assets/standard_fonts/font.pfb',
      'document-parser-assets/wasm/decoder.wasm',
    ]);
    expect(emitFile.mock.calls[0][0].type).toBe('asset');
    expect(emitFile.mock.calls[0][0].source).toEqual(await readFile(join(root, 'cmaps/UniGB.bcmap')));
  });

  it('开发服务器映射同一路径且不允许越过资源目录读取', async () => {
    const root = await fixture();
    const plugin = documentParserAssets({ pdfjsRoot: root });
    let middleware: (request: { url: string }, response: { setHeader: ReturnType<typeof vi.fn>; end: ReturnType<typeof vi.fn> }, next: ReturnType<typeof vi.fn>) => Promise<void>;
    plugin.configureServer({ middlewares: { use: (handler: typeof middleware) => { middleware = handler; } } } as never);
    const response = { setHeader: vi.fn(), end: vi.fn() };
    const next = vi.fn();
    await middleware!({ url: '/document-parser-assets/cmaps/UniGB.bcmap' }, response, next);
    expect(response.end).toHaveBeenCalledWith(await readFile(join(root, 'cmaps/UniGB.bcmap')));
    expect(next).not.toHaveBeenCalled();
    response.end.mockClear();
    await middleware!({ url: '/document-parser-assets/../private.txt' }, response, next);
    expect(response.end).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });
});
