// 中文：测试稳定从此入口导入纯 helpers；Electron bundle 由此条件启动 runner。
import { safeErrorReason } from './documentParserPackagedSmoke.helpers';
import { runPackagedSmoke } from './documentParserPackagedSmoke.runner';

export {
  assertDocumentParserSmokeResult,
  assertRenderedImageSmokeResult,
  resolveDocumentParserPackagedSmokePaths,
} from './documentParserPackagedSmoke.helpers';
export type {
  DocumentParserPackagedSmokePaths,
  DocumentParserSmokeExpectations,
  RenderedImageSmokeExpectations,
} from './documentParserPackagedSmoke.helpers';

/** 中文：只在 Electron 主进程启动真实 Smoke；普通导入不启动窗口。 */
if (process.versions.electron) {
  void runPackagedSmoke().catch(error => {
    process.stderr.write(
      `document_parser_packaged_smoke_failed:${safeErrorReason(error)}\n`
    );
    void import('electron').then(({ app }) => app.exit(1));
  });
}
