// 中文：共享文档任务的生产组合根，只在此连接文件 IO、设置真相源及原 OCR 执行桥接。
import { createDocumentImportFileTask } from 'renderer/application/domain/documents/DocumentImportFileTask';
import type {
  DocumentImportDependencies,
  DocumentImportFileTask,
} from 'renderer/application/domain/documents/documentImportTypes';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { readDocumentFile } from 'renderer/facade/domain/DocumentFileFacade';
import { createBrowserDocumentParser } from 'renderer/infrastructure/documents/createBrowserDocumentParser';
import type { OcrRecognitionRequest, OcrResult } from 'shared/ocr/types';
import { getSelectedOcrCapabilityRoute } from '../factories/ocrCapabilityRoute';
import { notifyDocumentImportFailure } from './documentImportNotifications';
import { getNotificationRuntime } from './notificationRuntime';

/** 中文：原 preload OCR API 的最小能力，文档不另建识别执行器。 */
interface DocumentOcrBridge {
  /** 中文：走原三来源 OCR 公共生命周期。 */ recognizeScreenshot(
    request: OcrRecognitionRequest
  ): Promise<OcrResult>;
  /** 中文：中止同一请求，后续页不会启动。 */ cancelRecognition(
    requestKey: string
  ): Promise<boolean>;
}
/** 中文：生产组合根的可替换 IO，确定性测试不触碰真实 Provider。 */
export interface DocumentImportRuntimeDependencies {
  /** 中文：隔离解析线程工厂。 */ createParser?: DocumentImportDependencies['createParser'];
  /** 中文：设置页唯一 OCR 选择读取。 */ getOcrRoute?: DocumentImportDependencies['getOcrRoute'];
  /** 中文：现有 OCR preload 桥接。 */ ocr?: DocumentOcrBridge;
  /** 中文：全局消息通知中心。 */ notificationCenter?: Pick<
    NotificationCenter,
    'notify'
  >;
}
/** 中文：把有限错误送入现有通知中心，入口不额外堆错误正文。 */
export const notifyDocumentImport = (
  /** 中文：有限文档原因。 */ reason: string
) => notifyDocumentImportFailure(getNotificationRuntime().center, reason);

/** 中文：创建单一目标的文件导入任务；会话/JD/知识共用此入口。 */
export const createDocumentImportRuntime = (
  /** 中文：业务只提供最终正文消费与门禁。 */ options: Pick<
    DocumentImportDependencies,
    'onReady'
  >,
  /** 中文：测试可覆盖 IO，生产默认使用应用唯一设置和桥接。 */ dependencies: DocumentImportRuntimeDependencies = {}
): DocumentImportFileTask =>
  createDocumentImportFileTask({
    ...options,
    readFile: readDocumentFile,
    createParser: dependencies.createParser ?? createBrowserDocumentParser,
    getOcrRoute: dependencies.getOcrRoute ?? getSelectedOcrCapabilityRoute,
    notify: reason =>
      notifyDocumentImportFailure(
        dependencies.notificationCenter ?? getNotificationRuntime().center,
        reason
      ),
    recognize: (request, signal) =>
      new Promise((resolve, reject) => {
        const bridge =
          dependencies.ocr ??
          (typeof window !== 'undefined' ? window.App?.ocr : undefined);
        if (!bridge) {
          reject({
            reason: 'document_ocr_not_configured',
            code: 'provider_not_configured',
          });
          return;
        }
        const abort = () => {
          if (request.requestKey)
            void bridge
              .cancelRecognition(request.requestKey)
              .catch(() => undefined);
          reject({ reason: 'document_cancelled', code: 'fatal' });
        };
        if (signal.aborted) {
          abort();
          return;
        }
        signal.addEventListener('abort', abort, { once: true });
        bridge
          .recognizeScreenshot(request)
          .then(resolve, reject)
          .finally(() => signal.removeEventListener('abort', abort));
      }),
  });
