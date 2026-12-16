// 中文：面试资料的薄翻译包装；短状态和动作由业务中立控件展示。
import { useTranslation } from 'react-i18next';
import { DocumentImportStatus } from 'renderer/shared/ui/documents/DocumentImportStatus';
import type { DocumentImportControl } from './contextDocumentImportTypes';

/** 中文：保持原面试资料入口的展示参数。 */
export interface ContextDocumentImportStatusProps {
  /** 中文：资料槽位的安全导入投影与动作。 */
  control?: DocumentImportControl;
}

/** 中文：仅注入面试翻译，不拥有任务、文件 IO 或 Provider。 */
export const ContextDocumentImportStatus = ({
  control,
}: ContextDocumentImportStatusProps) => {
  const { t } = useTranslation('interview');
  const key = 'contextPanel.documentImport';
  return (
    <DocumentImportStatus
      control={control}
      text={{
        phase: {
          idle: t(`${key}.phase.idle`),
          validating: t(`${key}.phase.validating`),
          parsing: t(`${key}.phase.parsing`),
          waiting_ocr: t(`${key}.phase.waiting_ocr`),
          ocr: t(`${key}.phase.ocr`),
          preview: t(`${key}.phase.preview`),
          partial: t(`${key}.phase.partial`),
          failed: t(`${key}.phase.failed`),
          cancelled: t(`${key}.phase.cancelled`),
          paused: t(`${key}.phase.paused`),
        },
        pages: (completed, total) => t(`${key}.pages`, { completed, total }),
        failedPages: pages =>
          t(`${key}.failedPages`, { pages: pages.join(', ') }),
        layoutWarning: pages =>
          t(`${key}.layoutWarning`, { pages: pages.join(', ') }),
        layoutWarningMany: count => t(`${key}.layoutWarningMany`, { count }),
        ocrRoute: (provider, source) =>
          t(`${key}.ocrRoute`, { provider, source }),
        ocrConfigure: t(`${key}.ocrConfigure`),
        pausedDescription: {
          parsing: t(`${key}.pausedDescription.parsing`),
          ocr: t(`${key}.pausedDescription.ocr`),
        },
        source: {
          local: t(`${key}.source.local`),
          byok: t(`${key}.source.byok`),
          server: t(`${key}.source.server`),
        },
        pageDetails: {
          heading: t(`${key}.pageDetails.heading`),
          kind: {
            text: t(`${key}.pageDetails.kind.text`),
            scan: t(`${key}.pageDetails.kind.scan`),
            mixed: t(`${key}.pageDetails.kind.mixed`),
            blank: t(`${key}.pageDetails.kind.blank`),
          },
          status: {
            complete: t(`${key}.pageDetails.status.complete`),
            pending: t(`${key}.pageDetails.status.pending`),
            processing: t(`${key}.pageDetails.status.processing`),
            failed: t(`${key}.pageDetails.status.failed`),
            skipped: t(`${key}.pageDetails.status.skipped`),
          },
          pageNumber: page => String(page).padStart(2, '0'),
          target: pages =>
            t(`${key}.pageDetails.target`, { pages: pages.join('、') }),
          targetMany: count => t(`${key}.pageDetails.targetMany`, { count }),
          modelLabel: t(`${key}.pageDetails.modelLabel`),
          modelUnavailable: t(`${key}.pageDetails.modelUnavailable`),
          confirmOcr: pages =>
            t(`${key}.pageDetails.confirmOcr`, {
              pages: pages.join('、'),
              count: pages.length,
            }),
          confirmOcrMany: count =>
            t(`${key}.pageDetails.confirmOcrMany`, { count }),
          startOcr: pages =>
            t(`${key}.pageDetails.startOcr`, {
              pages: pages.join('、'),
              count: pages.length,
            }),
          startOcrMany: count =>
            t(`${key}.pageDetails.startOcrMany`, { count }),
          consent: {
            local: t(`${key}.pageDetails.consent.local`),
            byok: t(`${key}.pageDetails.consent.byok`),
            server: t(`${key}.pageDetails.consent.server`),
          },
          processingSummary: t(`${key}.pageDetails.processingSummary`),
        },
        cancel: t(`${key}.cancel`),
        pausing: t(`${key}.pausing`),
        pause: t(`${key}.pause`),
        resume: t(`${key}.resume`),
        remove: t(`${key}.remove`),
        retry: t(`${key}.retry`),
        acceptPartial: t(`${key}.acceptPartial`),
        continueOcr: t(`${key}.continueOcr`),
        encoding: t(`${key}.encoding`),
        utf8: t(`${key}.utf8`),
        gb18030: t(`${key}.gb18030`),
        pageOcr: {
          pageRangeLabel: t(`${key}.pageOcr.pageRangeLabel`),
          pageRangePlaceholder: t(`${key}.pageOcr.pageRangePlaceholder`),
          action: t(`${key}.pageOcr.action`),
        },
      }}
    />
  );
};
