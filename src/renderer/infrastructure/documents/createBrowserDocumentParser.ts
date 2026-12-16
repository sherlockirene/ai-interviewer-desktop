// 中文：生产解析会话绑定模块 Worker 与应用自身的离线资源，不保存业务状态。
import DocumentParserWorker from './documentParser.worker?worker&inline';
import {
  type DocumentParserDiagnostic,
  type DocumentParserSession,
  type DocumentWorkerPort,
  createDocumentParserSession,
} from './documentParserClient';

/** 中文：创建当前应用页面的隔离解析会话，资源基址由基础设施固定。 */
export const createBrowserDocumentParser = (): DocumentParserSession => {
  const assetBaseUrl = new URL('./document-parser-assets/', document.baseURI)
    .href;
  const session = createDocumentParserSession({
    onDiagnostic: (event: DocumentParserDiagnostic) => {
      if (typeof window === 'undefined') return;
      window.App?.logger?.warn('document_import.parser_diagnostic', {
        ...event,
        rendererProtocol: window.location.protocol,
        isSecureContext: window.isSecureContext,
      });
    },
    createWorker: () =>
      new DocumentParserWorker() as unknown as DocumentWorkerPort,
  });
  return {
    parse: (input, options = {}) =>
      session.parse(input, { ...options, assetBaseUrl }),
    renderPage: session.renderPage,
    dispose: session.dispose,
  };
};
