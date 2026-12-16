// 中文：包内解析 Smoke 的路径定位和有限结果断言。
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { DOCUMENT_IMPORT_POLICY } from '../src/shared/documents/policy';

/** 中文：Smoke 使用的 renderer 与真实二进制夹具目录。 */
export type DocumentParserPackagedSmokePaths = {
  /** 中文：Electron 生产 renderer 编译输出目录。 */
  rendererRoot: string;
  /** 中文：真实文档解析夹具目录。 */
  fixturesRoot: string;
  /** 中文：生产构建生成的独立解析 Worker 文件。 */
  workerPath: string;
  /** 中文：PDF.js 随包提供的离线资源根目录。 */
  parserAssetsRoot: string;
  /** 中文：本次 Smoke 使用的真实文本、Office、PDF 和图像夹具。 */
  fixtures: {
    /** 中文：GB18030 编码的真实简历文本。 */
    text: string;
    /** 中文：包含表格的中文 DOCX 简历。 */
    docx: string;
    /** 中文：含两页可提取文本的 PDF。 */
    textPdf: string;
    /** 中文：文本页、扫描页和空白页混排的 PDF。 */
    mixedPdf: string;
    /** 中文：800×1000 的真实扫描 PNG。 */
    png: string;
    /** 中文：EXIF Orientation 6 的真实 JPEG。 */
    exif6Jpeg: string;
  };
};

/** 中文：真实解析结果的最小验收要求。 */
export type DocumentParserSmokeExpectations = {
  /** 中文：全文必须包含的稳定夹具标记。 */
  textIncludes: string[];
  /** 中文：页号必须严格按此顺序返回。 */
  pageNumbers: number[];
  /** 中文：提供时要求页面状态逐项完全一致。 */
  pageStatuses?: string[];
  /** 中文：提供时检查每一页上应有的文本标记。 */
  pageTextIncludes?: string[][];
};

/** 中文：渲染位图需要满足的可选尺寸与来源。 */
export type RenderedImageSmokeExpectations = {
  /** 中文：期望的校正后输出宽度。 */
  width?: number;
  /** 中文：期望的校正后输出高度。 */
  height?: number;
  /** 中文：期望由文件解码或 PDF 页面渲染得到。 */
  source?: 'file' | 'document';
};

const FIXTURE_NAMES = {
  text: 'gb18030.txt',
  docx: 'resume-zh.docx',
  textPdf: 'text-two-page.pdf',
  mixedPdf: 'mixed-three-page.pdf',
  png: 'scan.png',
  exif6Jpeg: 'scan-exif-6.jpg',
} as const;
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/** 中文：定位生产 Worker、离线资源和跨平台解析夹具。 */
export function resolveDocumentParserPackagedSmokePaths(
  /** 中文：调用方显式提供的生产 renderer 与夹具目录。 */
  roots: { rendererRoot: string; fixturesRoot: string }
): DocumentParserPackagedSmokePaths {
  const rendererRoot = resolve(roots.rendererRoot);
  const fixturesRoot = resolve(roots.fixturesRoot);
  const assetsRoot = join(rendererRoot, 'assets');
  const workerNames = existsSync(assetsRoot)
    ? readdirSync(assetsRoot).filter(name =>
        /^documentParser\.worker-.+\.js$/i.test(name)
      )
    : [];
  if (workerNames.length !== 1) {
    throw new Error('document_parser_worker_not_found');
  }
  if (!existsSync(join(rendererRoot, 'index.html'))) {
    throw new Error('document_parser_renderer_index_not_found');
  }

  const parserAssetsRoot = join(rendererRoot, 'document-parser-assets');
  for (const directory of ['cmaps', 'standard_fonts', 'wasm']) {
    const path = join(parserAssetsRoot, directory);
    if (!existsSync(path) || readdirSync(path).length === 0) {
      throw new Error('document_parser_offline_assets_not_found');
    }
  }

  const fixtures = Object.fromEntries(
    Object.entries(FIXTURE_NAMES).map(([key, fileName]) => [
      key,
      join(fixturesRoot, fileName),
    ])
  ) as DocumentParserPackagedSmokePaths['fixtures'];
  if (Object.values(fixtures).some(path => !existsSync(path))) {
    throw new Error('document_parser_fixture_not_found');
  }

  return {
    rendererRoot,
    fixturesRoot,
    workerPath: join(assetsRoot, workerNames[0]),
    parserAssetsRoot,
    fixtures,
  };
}

/** 中文：断言真实解析响应包含预期文本、页序和页状态。 */
export function assertDocumentParserSmokeResult(
  /** 中文：Worker 返回的生产解析响应。 */
  result: unknown,
  /** 中文：此类真实文件必须满足的最小文本和页序证据。 */
  expected: DocumentParserSmokeExpectations
): { completeness: string; pageNumbers: number[] } {
  if (!isRecord(result) || typeof result.text !== 'string') {
    throw new Error('document_parser_result_invalid');
  }
  const text = result.text;
  const pages = result.pages;
  if (
    !Array.isArray(pages) ||
    typeof result.completeness !== 'string' ||
    pages.some(
      page =>
        !isRecord(page) ||
        !Number.isInteger(page.pageNumber) ||
        typeof page.status !== 'string' ||
        typeof page.text !== 'string'
    )
  ) {
    throw new Error('document_parser_result_invalid');
  }

  const validPages = pages as Array<Record<string, unknown>>;
  const pageNumbers = validPages.map(page => page.pageNumber as number);
  const pageStatuses = validPages.map(page => page.status as string);
  if (!sameItems(pageNumbers, expected.pageNumbers)) {
    throw new Error('document_parser_page_order_invalid');
  }
  if (
    expected.pageStatuses &&
    !sameItems(pageStatuses, expected.pageStatuses)
  ) {
    throw new Error('document_parser_page_status_invalid');
  }
  if (
    expected.textIncludes.some(marker => !text.includes(marker)) ||
    expected.pageTextIncludes?.some((markers, index) => {
      const pageText = validPages[index]?.text;
      return (
        typeof pageText !== 'string' ||
        markers.some(marker => !pageText.includes(marker))
      );
    })
  ) {
    throw new Error('document_parser_text_invalid');
  }
  return { completeness: result.completeness as string, pageNumbers };
}

/** 中文：断言渲染图像为有界 PNG，且尺寸符合方向校正预期。 */
export function assertRenderedImageSmokeResult(
  /** 中文：Worker 返回的页面或图片 OCR 输入摘要。 */
  result: unknown,
  /** 中文：此图片需要满足的可选方向、尺寸和来源要求。 */
  expected: RenderedImageSmokeExpectations = {}
): { width: number; height: number; format: 'image/png'; source: string } {
  if (
    !isRecord(result) ||
    result.format !== 'image/png' ||
    typeof result.source !== 'string' ||
    !Number.isInteger(result.width) ||
    !Number.isInteger(result.height)
  ) {
    throw new Error('document_parser_image_invalid');
  }
  const source = result.source as string;
  const width = result.width as number;
  const height = result.height as number;
  const magic = Array.isArray(result.magic)
    ? result.magic
    : result.magic instanceof Uint8Array
      ? Array.from(result.magic)
      : [];
  if (!sameItems(magic, PNG_SIGNATURE)) {
    throw new Error('document_parser_image_magic_invalid');
  }
  if (
    width <= 0 ||
    height <= 0 ||
    width > DOCUMENT_IMPORT_POLICY.maxImageEdge ||
    height > DOCUMENT_IMPORT_POLICY.maxImageEdge ||
    width * height > DOCUMENT_IMPORT_POLICY.maxImagePixels
  ) {
    throw new Error('document_parser_image_bounds_invalid');
  }
  if (
    (expected.width !== undefined && width !== expected.width) ||
    (expected.height !== undefined && height !== expected.height) ||
    (expected.source !== undefined && source !== expected.source)
  ) {
    throw new Error('document_parser_image_dimensions_invalid');
  }
  return { width, height, format: 'image/png', source };
}

/** 中文：仅记录稳定错误码，避免向报告或终端写入路径和底层消息。 */
export function safeErrorReason(
  /** 中文：本地解析、断言或运行时异常。 */
  error: unknown
): string {
  const message = error instanceof Error ? error.message : 'unknown_error';
  return /^[a-z0-9_:-]{1,160}$/i.test(message)
    ? message
    : 'document_parser_unexpected_error';
}

/** 中文：拆解 Smoke 自身包装的阶段错误，不扩展或暴露底层消息。 */
export function parseSmokeStepFailure(
  /** 中文：已限制字符集和长度的 Smoke 错误码。 */
  errorCode: string
): { step: string; reason: string } | undefined {
  const match =
    /^document_parser_step_failed:([a-z0-9_]+):([a-z0-9_:-]{1,64})$/i.exec(
      errorCode
    );
  if (!match) return undefined;
  return { step: match[1], reason: match[2] };
}

/** 中文：给结果断言补上稳定阶段名和有限错误原因。 */
export function assertSmokeStep<T>(
  /** 中文：固定 ASCII 阶段标识，不含路径或文件内容。 */
  step: string,
  /** 中文：该阶段唯一的本地结果断言。 */
  assertion: () => T
): T {
  try {
    return assertion();
  } catch (error) {
    throw new Error(
      `document_parser_step_failed:${step}:${safeErrorReason(error)}`
    );
  }
}

/** 中文：先写同目录临时文件，再重命名提交完整 JSON 报告。 */
export async function writeSmokeReportAtomically(
  /** 中文：用户指定的临时结果文件路径。 */
  resultPath: string,
  /** 中文：Smoke 通过证据或稳定失败原因。 */
  report: Record<string, unknown>
): Promise<void> {
  await mkdir(dirname(resultPath), { recursive: true });
  const temporaryPath = `${resultPath}.${process.pid}.tmp`;
  try {
    await writeFile(temporaryPath, `${JSON.stringify(report, null, 2)}\n`);
    await rename(temporaryPath, resultPath);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

/** 中文：验证对象形状，避免把错误或不完整 Worker 响应当作成功结果。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** 中文：比较小型页号、状态或 PNG 签名数组是否完全一致。 */
function sameItems(actual: unknown[], expected: unknown[]): boolean {
  return (
    actual.length === expected.length &&
    actual.every((value, index) => value === expected[index])
  );
}
