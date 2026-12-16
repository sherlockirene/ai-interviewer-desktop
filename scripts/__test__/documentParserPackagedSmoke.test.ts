// 中文：测试包内文档解析 Smoke 的路径和结果断言，不启动 Electron。
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertDocumentParserSmokeResult,
  assertRenderedImageSmokeResult,
  resolveDocumentParserPackagedSmokePaths,
} from '../documentParserPackagedSmoke';

const temporaryRoots: string[] = [];

afterEach(async () => {
  for (const root of temporaryRoots.splice(0)) {
    await rm(root, { recursive: true, force: true });
  }
});

const createBuildFixture = async () => {
  const root = await mkdtemp(join(tmpdir(), 'document-parser-packaged-smoke-'));
  temporaryRoots.push(root);
  const rendererRoot = join(root, 'renderer');
  const fixturesRoot = join(root, 'fixtures');
  const workerRoot = join(rendererRoot, 'assets');
  const parserAssetsRoot = join(rendererRoot, 'document-parser-assets');
  await mkdir(workerRoot, { recursive: true });
  await writeFile(join(rendererRoot, 'index.html'), '<html></html>');
  await writeFile(join(workerRoot, 'documentParser.worker-test.js'), 'worker');
  for (const directory of ['cmaps', 'standard_fonts', 'wasm']) {
    await mkdir(join(parserAssetsRoot, directory), { recursive: true });
    await writeFile(join(parserAssetsRoot, directory, 'offline.asset'), 'local');
  }
  await mkdir(fixturesRoot);
  for (const file of [
    'gb18030.txt',
    'resume-zh.docx',
    'text-two-page.pdf',
    'mixed-three-page.pdf',
    'scan.png',
    'scan-exif-6.jpg',
  ]) {
    await writeFile(join(fixturesRoot, file), 'fixture');
  }
  return { rendererRoot, fixturesRoot };
};

describe('包内文档解析 Smoke helpers', () => {
  it('定位生产 Worker、离线资源目录和跨平台解析夹具', async () => {
    const roots = await createBuildFixture();

    const result = resolveDocumentParserPackagedSmokePaths(roots);

    expect(result.workerPath).toBe(
      join(roots.rendererRoot, 'assets', 'documentParser.worker-test.js')
    );
    expect(result.parserAssetsRoot).toBe(
      join(roots.rendererRoot, 'document-parser-assets')
    );
    expect(result.fixtures).toEqual({
      text: join(roots.fixturesRoot, 'gb18030.txt'),
      docx: join(roots.fixturesRoot, 'resume-zh.docx'),
      textPdf: join(roots.fixturesRoot, 'text-two-page.pdf'),
      mixedPdf: join(roots.fixturesRoot, 'mixed-three-page.pdf'),
      png: join(roots.fixturesRoot, 'scan.png'),
      exif6Jpeg: join(roots.fixturesRoot, 'scan-exif-6.jpg'),
    });
  });

  it('缺少已构建 Worker 时明确拒绝运行包内 Smoke', async () => {
    const roots = await createBuildFixture();
    await rm(join(roots.rendererRoot, 'assets', 'documentParser.worker-test.js'));

    expect(() => resolveDocumentParserPackagedSmokePaths(roots)).toThrow(
      'document_parser_worker_not_found'
    );
  });

  it('校验中文抽取字段和 PDF 页号顺序，并拒绝损坏响应', () => {
    const parsed = {
      text: '中文简历：类型安全与模块设计',
      completeness: 'complete',
      pages: [
        { pageNumber: 1, status: 'text', text: '第一页中文简历' },
        { pageNumber: 2, status: 'text', text: '第二页类型安全与模块设计' },
      ],
    };

    expect(
      assertDocumentParserSmokeResult(parsed, {
        textIncludes: ['中文简历', '类型安全与模块设计'],
        pageNumbers: [1, 2],
        pageStatuses: ['text', 'text'],
      })
    ).toMatchObject({ completeness: 'complete', pageNumbers: [1, 2] });
    expect(() =>
      assertDocumentParserSmokeResult({ text: '损坏响应' }, {
        textIncludes: ['中文简历'],
        pageNumbers: [1],
      })
    ).toThrow('document_parser_result_invalid');
  });

  it('校验 PNG magic、方向校正尺寸和有界输出', () => {
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    expect(
      assertRenderedImageSmokeResult(
        {
          format: 'image/png',
          source: 'file',
          width: 800,
          height: 1000,
          magic: signature,
        },
        { width: 800, height: 1000 }
      )
    ).toMatchObject({ width: 800, height: 1000, format: 'image/png' });
    expect(() =>
      assertRenderedImageSmokeResult({
        format: 'image/png',
        source: 'file',
        width: 800,
        height: 1000,
        magic: [0, 1, 2, 3],
      })
    ).toThrow('document_parser_image_magic_invalid');
  });
});
