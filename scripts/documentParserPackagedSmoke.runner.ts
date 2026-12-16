// 中文：Electron 主进程 runner；隔离 profile 并拦截所有外部网络请求。
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BrowserWindow, Session } from 'electron';
import {
  assertDocumentParserSmokeResult,
  assertRenderedImageSmokeResult,
  assertSmokeStep,
  parseSmokeStepFailure,
  resolveDocumentParserPackagedSmokePaths,
  safeErrorReason,
  writeSmokeReportAtomically,
} from './documentParserPackagedSmoke.helpers';
import type { DocumentParserPackagedSmokePaths } from './documentParserPackagedSmoke.helpers';
import { rendererProbe } from './documentParserPackagedSmoke.renderer';

type SmokeCliOptions = {
  rendererRoot: string;
  fixturesRoot: string;
  resultPath: string;
};

/** 中文：读取跨平台参数，所有输入路径均可由父级验收命令覆盖。 */
function readSmokeCliOptions(
  /** 中文：Electron 启动参数中的路径选项。 */
  args: string[]
): SmokeCliOptions {
  const parsed: Record<string, string> = {};
  for (let index = 0; index < args.length; index += 1) {
    const [flag, inlineValue] = args[index].split(/=(.*)/s, 2);
    if (!flag.startsWith('--')) continue;
    const name = flag.slice(2);
    const value = inlineValue ?? args[index + 1];
    if (!value || value.startsWith('--')) {
      throw new Error(`document_parser_smoke_argument_missing:${name}`);
    }
    parsed[name] = value;
    if (inlineValue === undefined) index += 1;
  }
  return {
    rendererRoot: resolve(
      parsed['renderer-root'] ?? 'node_modules/.dev/renderer'
    ),
    fixturesRoot: resolve(
      parsed['fixtures-root'] ?? 'src/lib/file/documentExtraction/__fixtures__'
    ),
    resultPath: resolve(
      parsed['result-path'] ??
        join(tmpdir(), 'document-parser-packaged-smoke.json')
    ),
  };
}

/** 中文：Electron 主进程中运行真实 file:// Worker Smoke 并写入临时报告。 */
export async function runPackagedSmoke(): Promise<void> {
  const { app, BrowserWindow, session } = await import('electron');
  const options = readSmokeCliOptions(process.argv.slice(2));
  const report: Record<string, unknown> = {
    ok: false,
    protocol: 'file:',
    checks: {},
    externalRequests: [] as string[],
  };
  let tempProfile = '';
  let smokeWindow: BrowserWindow | undefined;
  let externalRequests: string[] = [];
  let smokeSession: Session | undefined;

  try {
    const paths = resolveDocumentParserPackagedSmokePaths(options);
    const preloadPath = join(
      dirname(paths.rendererRoot),
      'preload',
      'index.js'
    );
    if (!existsSync(preloadPath)) {
      throw new Error('document_parser_preload_not_found');
    }
    tempProfile = await mkdtemp(join(tmpdir(), 'document-parser-smoke-'));
    const userData = join(tempProfile, 'user-data');
    const sessionData = join(tempProfile, 'session-data');
    await Promise.all([
      mkdir(userData, { recursive: true }),
      mkdir(sessionData, { recursive: true }),
    ]);
    app.setName('document-parser-packaged-smoke');
    app.setPath('userData', userData);
    app.setPath('sessionData', sessionData);
    await app.whenReady();
    // 中文：所有清理和报告完成前，避免最后一个窗口关闭触发提前退出。
    app.on('before-quit', event => event.preventDefault());

    const partition = `document-parser-smoke-${Date.now()}`;
    const activeSession = session.fromPartition(partition, { cache: false });
    smokeSession = activeSession;
    externalRequests = [];
    activeSession.webRequest.onBeforeRequest(
      { urls: ['<all_urls>'] },
      (details, callback) => {
        const url = new URL(details.url);
        if (['file:', 'blob:', 'data:', 'about:'].includes(url.protocol)) {
          callback({ cancel: false });
          return;
        }
        externalRequests.push(
          url.origin === 'null' ? url.protocol : url.origin
        );
        callback({ cancel: true });
      }
    );

    smokeWindow = new BrowserWindow({
      width: 1000,
      height: 760,
      show: false,
      webPreferences: {
        session: activeSession,
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        // 中文：复用正式主窗口的 sandbox=false 和 preload 运行形状。
        sandbox: false,
        // 中文：Smoke 强制启用 webSecurity，避免正式窗口的 CORS 例外。
        webSecurity: true,
        allowRunningInsecureContent: false,
      },
    });
    smokeWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const rendererPrefix = pathToFileURL(`${paths.rendererRoot}${sep}`).href;
    smokeWindow.webContents.on('will-navigate', (event, url) => {
      if (!url.startsWith(rendererPrefix)) event.preventDefault();
    });
    smokeWindow.webContents.on('will-redirect', (event, url) => {
      if (!url.startsWith(rendererPrefix)) event.preventDefault();
    });
    await smokeWindow.loadFile(join(paths.rendererRoot, 'index.html'));

    const fixtures = Object.fromEntries(
      await Promise.all(
        Object.entries(paths.fixtures).map(async ([key, path]) => [
          key,
          (await readFile(path)).toString('base64'),
        ])
      )
    ) as Record<keyof DocumentParserPackagedSmokePaths['fixtures'], string>;
    const workerUrl = pathToFileURL(paths.workerPath).href;
    const assetBaseUrl = pathToFileURL(`${paths.parserAssetsRoot}${sep}`).href;
    const probeSource = `(${rendererProbe.toString()})(${JSON.stringify({
      workerUrl,
      assetBaseUrl,
      fixtures,
    })})`;
    const evidence = (await smokeWindow.webContents.executeJavaScript(
      probeSource,
      true
    )) as Record<string, unknown>;
    if (
      evidence.protocol !== 'file:' ||
      evidence.workerProtocol !== 'file:' ||
      evidence.assetProtocol !== 'file:'
    ) {
      throw new Error('document_parser_file_protocol_invalid');
    }

    const checks = {
      text: assertSmokeStep('txt_gb18030', () =>
        assertDocumentParserSmokeResult(evidence.text, {
          textIncludes: ['中文简历', '离线文档助手', '𠀀'],
          pageNumbers: [1],
          pageStatuses: ['text'],
        })
      ),
      docx: assertSmokeStep('docx', () =>
        assertDocumentParserSmokeResult(evidence.docx, {
          textIncludes: ['中文简历', '类型安全与模块设计'],
          pageNumbers: [1],
          pageStatuses: ['text'],
        })
      ),
      textPdf: assertSmokeStep('text_pdf', () =>
        assertDocumentParserSmokeResult(evidence.textPdf, {
          textIncludes: ['中文简历', '项目经验'],
          pageNumbers: [1, 2],
          pageStatuses: ['text', 'text'],
          pageTextIncludes: [['PAGE_ONE_END'], ['PAGE_TWO_END']],
        })
      ),
      mixedPdf: assertSmokeStep('mixed_pdf', () =>
        assertDocumentParserSmokeResult(evidence.mixedPdf, {
          textIncludes: ['TEXT_PAGE_ONLY'],
          pageNumbers: [1, 2, 3],
          pageStatuses: ['text', 'needs_ocr', 'blank'],
        })
      ),
      mixedScanPage: assertSmokeStep('mixed_pdf_scan_render', () =>
        assertRenderedImageSmokeResult(evidence.mixedRender, {
          source: 'document',
        })
      ),
      png: assertSmokeStep('png', () =>
        assertDocumentParserSmokeResult(evidence.png, {
          textIncludes: [],
          pageNumbers: [1],
          pageStatuses: ['needs_ocr'],
        })
      ),
      pngRender: assertSmokeStep('png_render', () =>
        assertRenderedImageSmokeResult(evidence.pngRender, {
          width: 800,
          height: 1000,
          source: 'file',
        })
      ),
      exif6Jpeg: assertSmokeStep('jpeg_exif6', () =>
        assertDocumentParserSmokeResult(evidence.exif6, {
          textIncludes: [],
          pageNumbers: [1],
          pageStatuses: ['needs_ocr'],
        })
      ),
      exif6Render: assertSmokeStep('jpeg_exif6_render', () =>
        assertRenderedImageSmokeResult(evidence.exif6Render, {
          width: 800,
          height: 1000,
          source: 'file',
        })
      ),
    };
    report.ok = true;
    report.checks = checks;
    report.workerUrl = workerUrl;
    report.assetBaseUrl = assetBaseUrl;
    report.workerProtocol = evidence.workerProtocol;
    report.assetProtocol = evidence.assetProtocol;
    report.externalRequests = externalRequests;
    report.externalRequestCount = externalRequests.length;
    report.electronVersion = process.versions.electron;
    report.rendererRoot = paths.rendererRoot;
    report.fixtureRoot = paths.fixturesRoot;
  } catch (error) {
    report.ok = false;
    report.externalRequests = externalRequests;
    report.externalRequestCount = externalRequests.length;
    const failure = parseSmokeStepFailure(safeErrorReason(error));
    report.error = failure?.reason ?? safeErrorReason(error);
    if (failure) report.failedStep = failure.step;
  } finally {
    let exitCode = report.ok === true ? 0 : 1;
    try {
      await writeSmokeReportAtomically(options.resultPath, report);
    } catch {
      exitCode = 1;
      process.stderr.write('document_parser_smoke_report_write_failed\n');
    }

    if (smokeWindow && !smokeWindow.isDestroyed()) {
      await smokeWindow.webContents
        .executeJavaScript(
          'window.__documentParserSmokeWorker?.terminate()',
          true
        )
        .catch(() => undefined);
      smokeWindow.webContents.stop();
    }
    if (smokeSession) {
      await smokeSession.closeAllConnections().catch(() => undefined);
      await smokeSession.clearStorageData().catch(() => undefined);
    }
    if (tempProfile) {
      await rm(tempProfile, { recursive: true, force: true }).catch(
        () => undefined
      );
    }
    if (smokeWindow && !smokeWindow.isDestroyed()) smokeWindow.destroy();
    app.exit(exitCode);
  }
}
