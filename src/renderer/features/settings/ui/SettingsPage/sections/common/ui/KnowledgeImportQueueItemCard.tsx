import { translateI18nText } from 'i18n/proxyText';
// 中文：每个文档从解析到完成始终使用一张生命周期卡片。
import { useEffect, useState } from 'react';
import type {
  KnowledgeDocumentImportControl,
  KnowledgeImportQueueItem,
} from 'renderer/application/domain/documents/knowledgeImportViewTypes';
import { DocumentFileTaskCard } from 'renderer/shared/ui/documents/DocumentFileTaskCard';
import type { DocumentFileTaskAction } from 'renderer/shared/ui/documents/DocumentFileTaskCard';
import { DocumentImportStatus } from 'renderer/shared/ui/documents/DocumentImportStatus';
import { DocumentLayoutWarning } from 'renderer/shared/ui/documents/DocumentLayoutWarning';
import { InlineRichTextEditor } from 'renderer/shared/ui/documents/InlineRichTextEditor';
import { UtilityActionButton } from 'renderer/shared/ui/primitives/UtilityActionButton';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import type { KnowledgeImportPanelText } from './KnowledgeImportPanel';

/** 中文：单文件卡片只消费应用快照与本地化显示文案。 */
export interface KnowledgeImportQueueItemCardProps {
  /** 中文：该文件的独立任务、目标知识库和可选待确认正文。 */
  item: KnowledgeImportQueueItem;
  /** 中文：页面层注入运行时动作，不在卡片内访问 Provider。 */
  control: KnowledgeDocumentImportControl;
  /** 中文：设置页提供的任务阶段与操作文案。 */
  text: KnowledgeImportPanelText;
  /** 中文：通知批量操作该文件是否有尚未保存的编辑。 */
  onDirtyChange?: (id: string, dirty: boolean) => void;
}

/** 中文：把解析、正文确认、分块索引状态投影到同一文件卡片。 */
export const KnowledgeImportQueueItemCard = ({
  item,
  control,
  text,
  onDirtyChange,
}: KnowledgeImportQueueItemCardProps) => {
  const [pageNumber, setPageNumber] = useState(1);
  const [draft, setDraft] = useState('');
  const [savedText, setSavedText] = useState('');
  const [saving, setSaving] = useState(false);
  const [pageRange, setPageRange] = useState('');
  const { fileImport, job, preview } = item;
  const pages =
    preview?.pages ??
    (preview
      ? [{ pageNumber: 1, text: preview.text, contentFormat: 'plain' as const }]
      : []);
  const page = pages.find(value => value.pageNumber === pageNumber) ?? pages[0];
  const dirty = !!page && draft !== savedText;
  useEffect(() => {
    setDraft(page?.text ?? '');
    setSavedText(page?.text ?? '');
  }, [page?.pageNumber, page?.text]);
  useEffect(() => {
    onDirtyChange?.(item.id, dirty);
  }, [dirty, item.id, onDirtyChange]);
  useEffect(
    () => () => onDirtyChange?.(item.id, false),
    [item.id, onDirtyChange]
  );
  const tr = (key: string, fallback: string) =>
    translateI18nText(
      'settings',
      `page.knowledgeBase.sourceTable.${key}`,
      fallback
    );
  const savePage = async (value: string, format: 'plain' | 'markdown') => {
    if (!page || !control.editPage || saving) return false;
    setSaving(true);
    try {
      const saved = await control.editPage(
        page.pageNumber,
        value,
        item.id,
        format
      );
      if (saved) {
        setDraft(value);
        setSavedText(value);
        onDirtyChange?.(item.id, false);
      }
      return saved;
    } finally {
      setSaving(false);
    }
  };
  const canRequestOcrPages = Boolean(
    preview &&
      !item.preparingPreview &&
      fileImport.phase === 'preview' &&
      fileImport.canReRecognizePages
  );
  const importPreparing =
    item.preparingPreview === true ||
    ['validating', 'parsing', 'waiting_ocr', 'ocr'].includes(fileImport.phase);

  if (job && job.status !== 'awaiting_confirmation') {
    const acknowledged = job.chunks.filter(
      chunk => chunk.status === 'acknowledged'
    ).length;
    const canRetry =
      !job.deletionPending &&
      (['failed', 'cancelled', 'interrupted'] as const).includes(
        job.status as 'failed' | 'cancelled' | 'interrupted'
      );
    const actions: DocumentFileTaskAction[] = [
      ...(job.status === 'indexing'
        ? [
            {
              id: 'pause' as const,
              label: text.job.pause,
              onClick: () => void control.pauseJob(job.id),
            },
          ]
        : []),
      ...(job.status === 'paused'
        ? [
            {
              id: 'resume' as const,
              label: text.job.resume,
              onClick: () => void control.resumeJob(job.id),
            },
          ]
        : []),
      ...(canRetry
        ? [
            {
              id: 'retry' as const,
              label: text.job.retry,
              onClick: () => void control.retryJob(job.id),
            },
          ]
        : []),
      ...((['indexing', 'paused'] as KnowledgeImportJob['status'][]).includes(
        job.status
      )
        ? [
            {
              id: 'cancel' as const,
              label: text.job.cancel,
              onClick: () => void control.cancelJob(job.id),
            },
          ]
        : []),
      ...((
        ['failed', 'cancelled', 'interrupted'] as KnowledgeImportJob['status'][]
      ).includes(job.status)
        ? [
            {
              id: 'remove' as const,
              label: text.status.remove,
              onClick: () => void control.removeFile(item.id),
            },
          ]
        : []),
    ];
    const failureStatus =
      job.reason === 'embedding_failed'
        ? tr(
            'embeddingFailed',
            'Embedding generation failed. Check the selected service and retry.'
          )
        : job.reason === 'vector_store_failed'
          ? tr(
              'vectorStoreFailed',
              'Vector storage failed. Check the local storage service and retry.'
            )
          : tr(
              'indexFailed',
              'Indexing did not complete. Retry the failed chunks.'
            );
    const status =
      job.status === 'failed' ? failureStatus : text.job.status[job.status];
    const statusTone =
      job.status === 'failed'
        ? 'error'
        : job.status === 'ready'
          ? 'success'
          : ['paused', 'cancelled', 'interrupted'].includes(job.status)
            ? 'warning'
            : 'neutral';

    return (
      <DocumentFileTaskCard
        testId={`knowledge-import-item-${item.id}`}
        fileName={item.fileName}
        state={job.status}
        status={status}
        statusTone={statusTone}
        progress={{
          label: text.job.progress(acknowledged, job.chunks.length),
          summary: text.job.progress(acknowledged, job.chunks.length),
          current: acknowledged,
          total: job.chunks.length,
        }}
        actions={actions}
        appearance="row"
      >
        <div className="flex flex-wrap items-center gap-2 text-[length:var(--ui-font-size-11px)]">
          <span className="text-[var(--ui-text-subtle)]">
            {text.destination.targetLabel}
          </span>
          <span className="rounded border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-1.5 py-0.5 text-[var(--ui-text-secondary)]">
            {item.knowledgeBaseName}
          </span>
          <span className="rounded border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-1.5 py-0.5 text-[var(--ui-text-secondary)]">
            {job.embedding.route.model}
          </span>
        </div>
      </DocumentFileTaskCard>
    );
  }

  if (preview) {
    const actions: DocumentFileTaskAction[] = [
      {
        id: 'remove',
        label: text.status.remove,
        onClick: () => void control.removeFile(item.id),
      },
    ];
    return (
      <DocumentFileTaskCard
        testId={`knowledge-import-item-${item.id}`}
        fileName={item.fileName}
        state="preview"
        status={text.status.phase.preview}
        statusTone="success"
        actions={actions}
        appearance="row"
        headerBadges={
          <span className="rounded-md bg-[var(--ui-surface-raised)] px-2 py-0.5 text-xs text-[var(--ui-text-secondary)]">
            {text.preview.characters(preview.characters)}
          </span>
        }
      >
        <div data-knowledge-import-preview className="space-y-3">
          {!job && (
            <span className="text-xs text-[color:var(--ui-status-warning)]">
              {text.preview.modelUnavailable}
            </span>
          )}
          {preview.layoutWarningPages?.length && text.status.layoutWarning ? (
            <DocumentLayoutWarning
              pages={preview.layoutWarningPages}
              describe={text.status.layoutWarning}
              summarize={text.status.layoutWarningMany}
            />
          ) : null}
          {canRequestOcrPages && text.status.pageOcr ? (
            <div className="flex flex-wrap items-end gap-2 rounded-md bg-[var(--ui-surface-raised)]/60 p-2">
              <label className="flex min-w-40 flex-1 flex-col gap-1 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)]">
                <span>{text.status.pageOcr.pageRangeLabel}</span>
                <input
                  value={pageRange}
                  onChange={event => setPageRange(event.target.value)}
                  placeholder={text.status.pageOcr.pageRangePlaceholder}
                  className="ui-field min-h-8 rounded-md border border-[var(--ui-input-border)] bg-[var(--ui-surface-input)] px-2 text-xs text-[var(--ui-text-primary)]"
                />
              </label>
              <UtilityActionButton
                variant="secondary"
                disabled={!pageRange.trim() || importPreparing}
                onClick={() => void control.requestOcrPages(pageRange, item.id)}
              >
                {text.status.pageOcr.action}
              </UtilityActionButton>
            </div>
          ) : null}
          {page && (
            <>
              {pages.length > 1 ? (
                <select
                  aria-label={tr('page', 'Page')}
                  disabled={dirty || saving}
                  value={page.pageNumber}
                  onChange={event => setPageNumber(Number(event.target.value))}
                  className="ui-field rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-input)] px-2 py-1 text-xs"
                >
                  {pages.map(value => (
                    <option key={value.pageNumber} value={value.pageNumber}>
                      {tr('page', 'Page')} {value.pageNumber}
                    </option>
                  ))}
                </select>
              ) : null}
              <InlineRichTextEditor
                shellTestId="knowledge-preview-editor-shell"
                editorTestId="knowledge-inline-editor"
                ariaLabel={tr('body', 'Document text')}
                expandLabel={tr('fullscreen', 'Open full editor')}
                modalTitle={tr('editorTitle', 'Edit document')}
                closeLabel={tr('close', 'Close')}
                expandedDescription={tr(
                  'restructure',
                  'Saving reanalyzes document structure before indexing.'
                )}
                value={draft}
                onChange={setDraft}
                readOnly={!control.editPage}
                saving={saving}
                onExpandedSave={value =>
                  savePage(
                    value,
                    value === page.text ? page.contentFormat : 'markdown'
                  )
                }
              />
            </>
          )}
          {(!job && fileImport.phase === 'preview') || (dirty && page) ? (
            <div
              data-testid="knowledge-preview-inline-actions"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              {!job && fileImport.phase === 'preview' ? (
                <UtilityActionButton
                  variant="secondary"
                  disabled={importPreparing}
                  onClick={() => void control.confirm(item.id)}
                >
                  {text.preview.recheckModel ?? 'Check model again'}
                </UtilityActionButton>
              ) : null}
              {dirty && page && (
                <>
                  <UtilityActionButton
                    variant="quiet"
                    data-testid="knowledge-discard-inline"
                    disabled={saving}
                    onClick={() => setDraft(savedText)}
                  >
                    {tr('discardText', 'Discard changes')}
                  </UtilityActionButton>
                  <UtilityActionButton
                    variant="secondary"
                    data-testid="knowledge-save-inline"
                    disabled={saving || !control.editPage}
                    onClick={() => void savePage(draft, page.contentFormat)}
                  >
                    {tr('saveText', 'Save text')}
                  </UtilityActionButton>
                </>
              )}
            </div>
          ) : null}
        </div>
      </DocumentFileTaskCard>
    );
  }

  return (
    <div data-testid={`knowledge-import-item-${item.id}`}>
      <DocumentImportStatus
        appearance="row"
        control={{
          state: fileImport,
          onCancelImport: () => control.cancelFile(item.id),
          onPauseImport: () => control.pauseFile(item.id),
          onResumeImport: () => void control.resumeFile(item.id),
          onRemoveImport: () => void control.removeFile(item.id),
          onRetryImport: () => control.retryFile(fileImport.encoding, item.id),
          onAcceptPartial: () => control.acceptPartial(item.id),
          onEncodingChange: encoding => control.retryFile(encoding, item.id),
          onContinueOcr: () => control.continueOcr(item.id),
        }}
        text={text.status}
      />
    </div>
  );
};
