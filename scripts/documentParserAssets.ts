// 中文：将 PDF.js 的必要资源打入应用，并为开发服务器提供相同的本地路径。
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import type { OutputAsset } from 'rollup';
import type { ViteDevServer } from 'vite';

const RESOURCE_PREFIX = '/document-parser-assets/';
const RESOURCE_DIRECTORIES = ['cmaps', 'standard_fonts', 'wasm'];
const CONTENT_TYPES: Record<string, string> = {
  wasm: 'application/wasm',
  js: 'text/javascript',
  bcmap: 'application/octet-stream',
};

/** 中文：读取已安装 PDF.js 目录中的全部本地资源，以相对路径建立清单。 */
const collectResources = (root: string): Map<string, Buffer> => {
  const assets = new Map<string, Buffer>();
  const visit = (directory: string): void => {
    for (const entry of readdirSync(join(root, directory), {
      withFileTypes: true,
    }).sort((left, right) => left.name.localeCompare(right.name))) {
      const path = `${directory}/${entry.name}`;
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile()) assets.set(path, readFileSync(join(root, path)));
    }
  };
  for (const directory of RESOURCE_DIRECTORIES) visit(directory);
  return assets;
};

/**
 * 中文：创建资源插件；资源只来自已安装依赖或本地测试目录。
 * @param options 构建阶段的依赖定位配置，不接受文件导入界面的输入。
 */
export const documentParserAssets = (
  options: {
    /** 中文：可选的 PDF.js 本机根目录，测试时可替换为临时夹具目录。 */
    pdfjsRoot?: string;
  } = {}
) => {
  const require = createRequire(import.meta.url);
  const root =
    options.pdfjsRoot ?? dirname(require.resolve('pdfjs-dist/package.json'));
  const assets = collectResources(resolve(root));
  return {
    /** 中文：Vite 插件的稳定标识。 */
    name: 'document-parser-assets',
    /** 中文：将清单中的字节按原目录结构写入生产构建输出。 */
    generateBundle(this: {
      /** 中文：Rollup 提供的静态资源输出 IO。 */
      emitFile(
        asset: Pick<OutputAsset, 'type' | 'fileName' | 'source'>
      ): unknown;
    }) {
      for (const [path, source] of assets) {
        this.emitFile({
          type: 'asset',
          fileName: `${RESOURCE_PREFIX.slice(1)}${path}`,
          source,
        });
      }
    },
    /** 中文：开发服务器提供与包内一致的资源路径，仅读取清单内文件。 */
    configureServer(server: ViteDevServer) {
      server.middlewares.use((request, response, next) => {
        let path: string;
        try {
          path = decodeURIComponent((request.url ?? '').split('?')[0]);
        } catch {
          next();
          return;
        }
        if (!path.startsWith(RESOURCE_PREFIX)) {
          next();
          return;
        }
        const resource = path.slice(RESOURCE_PREFIX.length);
        if (resource.split('/').some(part => part === '..' || part === '.')) {
          next();
          return;
        }
        const source = assets.get(resource);
        if (!source) {
          next();
          return;
        }
        const extension = resource.split('.').at(-1) ?? '';
        response.setHeader(
          'Content-Type',
          CONTENT_TYPES[extension] ?? 'application/octet-stream'
        );
        response.end(source);
      });
    },
  };
};
