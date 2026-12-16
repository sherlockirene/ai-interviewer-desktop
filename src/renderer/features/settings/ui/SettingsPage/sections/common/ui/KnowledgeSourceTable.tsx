import { translateI18nText } from 'i18n/proxyText';
import { FileText, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import { UtilityActionButton } from 'renderer/shared/ui/primitives/UtilityActionButton';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import type {
  KnowledgeBaseListItem,
  SettingsKnowledgeBaseText,
} from './knowledgeBaseSectionTypes';

/** 中文：表格需要的资料快照、真实任务及设置动作。 */
interface KnowledgeSourceTableProps {
  /** 中文：可展示的已入库资料。 */ bases: KnowledgeBaseListItem[];
  /** 中文：当前是否展示扩展统计列。 */ moreColumns: boolean;
  /** 中文：按资料定位真实任务，历史残余无可靠文件时返回空列表。 */ jobsForSource: (
    base: KnowledgeBaseListItem
  ) => KnowledgeImportJob[];
  /** 中文：正在处理中的资料不能切换检索。 */ hasPendingImport: (
    base: KnowledgeBaseListItem
  ) => boolean;
  /** 中文：既有设置文案。 */ text: SettingsKnowledgeBaseText;
  /** 中文：更新是否参与检索。 */ onToggle: (
    id: string,
    enabled: boolean
  ) => void;
  /** 中文：确认后请求删除资料及其向量。 */ onRemove: (id: string) => void;
  /** 中文：保存资料别名。 */ onRename: (id: string, name: string) => void;
}
const sourceText = (
  /** 中文：资料表格翻译键。 */ key: string,
  /** 中文：翻译不可用时显示的文案。 */ fallback: string
) =>
  translateI18nText(
    'settings',
    `page.knowledgeBase.sourceTable.${key}`,
    fallback
  );
const cell = 'border-b border-[var(--ui-border)] py-3 pr-4';
const formatNumber = (value?: number) =>
  value === undefined ? '—' : new Intl.NumberFormat().format(value);
/** 中文：以易读单位展示已知的原文件字节数。 */
const formatSize = (/** 中文：文件实际字节数。 */ bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KiB', 'MiB', 'GiB'];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(size)} ${units[unit]}`;
};
const formatDuration = (value?: number) =>
  value === undefined
    ? '—'
    : value < 1000
      ? `${Math.round(value)} ms`
      : `${(value / 1000).toFixed(1)} s`;

/** 中文：每份资料一行；可选统计列横向滚动，删除始终固定在右侧。 */
export const KnowledgeSourceTable = ({
  bases,
  moreColumns,
  jobsForSource,
  hasPendingImport,
  text,
  onToggle,
  onRemove,
  onRename,
}: KnowledgeSourceTableProps) => {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [deleting, setDeleting] = useState<KnowledgeBaseListItem | null>(null);
  const saveName = (base: KnowledgeBaseListItem) => {
    if (draft.trim() && draft.trim() !== base.name)
      onRename(base.id, draft.trim());
    setEditing(null);
  };
  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-card)]">
        <table
          style={{ minWidth: moreColumns ? 1700 : 660 }}
          className="w-full border-separate border-spacing-0 text-left text-xs"
        >
          <thead className="text-[var(--ui-text-subtle)]">
            <tr>
              <th className={`${cell} px-4 font-normal`}>{text.searchLabel}</th>
              <th className={`${cell} font-normal`}>{text.nameLabel}</th>
              <th className={`${cell} font-normal`}>{text.embeddingColumn}</th>
              <th className={`${cell} font-normal`}>
                {sourceText('chunks', 'Chunks')}
              </th>
              <th className={`${cell} font-normal`}>
                {sourceText('date', 'Indexed')}
              </th>
              {moreColumns && (
                <>
                  <th
                    data-testid="knowledge-source-extra-columns"
                    className={`${cell} font-normal`}
                  >
                    {sourceText('characters', 'Characters')}
                  </th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('pages', 'Pages')}
                  </th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('fileSize', 'File size')}
                  </th>
                  <th className={`${cell} font-normal`}>OCR</th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('parseTime', 'Parsing')}
                  </th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('ocrTime', 'OCR time')}
                  </th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('chunkTime', 'Chunking')}
                  </th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('embeddingTime', 'Embedding')}
                  </th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('collectionTime', 'Collection setup')}
                  </th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('writeTime', 'Writing')}
                  </th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('indexTime', 'Indexing')}
                  </th>
                  <th className={`${cell} font-normal`}>
                    {sourceText('usage', 'Usage')}
                  </th>
                </>
              )}
              <th className="sticky right-0 z-10 border-b border-l border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-4 py-3 font-normal">
                {text.deleteLabel}
              </th>
            </tr>
          </thead>
          <tbody>
            {bases.map(base => {
              const jobs = jobsForSource(base);
              const job = jobs[0];
              const metrics = job?.metrics;
              const mismatch = !!base.isMismatched;
              const routeState = mismatch
                ? 'mismatched'
                : base.isCurrentEmbedding
                  ? 'matched'
                  : 'unknown';
              const reason = base.deletionPending
                ? translateI18nText(
                    'notification',
                    'documents.document_delete_failed',
                    'Deletion incomplete. Retry deletion.'
                  )
                : mismatch
                  ? text.mismatchTooltip.replace(
                      '{{provider}}',
                      base.mismatchProviderLabel ?? ''
                    )
                  : undefined;
              const usage = metrics?.embeddingUsage;
              return (
                <tr
                  key={base.id}
                  data-testid={`knowledge-base-row-${base.id}`}
                  title={reason}
                >
                  <td className={`${cell} px-4`}>
                    <input
                      data-testid="knowledge-base-search-checkbox"
                      type="checkbox"
                      aria-label={`${text.searchLabel}: ${base.name}`}
                      checked={
                        base.searchEnabled && !mismatch && !base.deletionPending
                      }
                      disabled={
                        base.deletionPending ||
                        mismatch ||
                        hasPendingImport(base) ||
                        (base.indexingStatus !== undefined &&
                          base.indexingStatus !== 'ready')
                      }
                      onChange={event =>
                        onToggle(base.id, event.target.checked)
                      }
                    />
                  </td>
                  <td className={cell}>
                    <div className="flex items-center gap-2">
                      <FileText
                        size={16}
                        className="shrink-0 text-[var(--ui-text-secondary)]"
                      />
                      <div>
                        <div className="flex items-center gap-1 font-medium">
                          {editing === base.id ? (
                            <input
                              autoFocus
                              data-testid="knowledge-base-name-input"
                              aria-label={text.nameLabel}
                              value={draft}
                              onChange={event => setDraft(event.target.value)}
                              onBlur={() => saveName(base)}
                              onKeyDown={event => {
                                if (event.key === 'Enter') saveName(base);
                                if (event.key === 'Escape') setEditing(null);
                              }}
                              className="ui-field w-36 rounded border border-[var(--ui-input-border)] bg-[var(--ui-surface-input)] px-1.5 py-1"
                            />
                          ) : (
                            <>
                              <span>{base.name}</span>
                              {!base.isDefault && (
                                <button
                                  type="button"
                                  aria-label={`${sourceText('rename', 'Rename')} ${base.name}`}
                                  onClick={() => {
                                    setDraft(base.name);
                                    setEditing(base.id);
                                  }}
                                  className="rounded p-1 text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)]"
                                >
                                  <Pencil size={12} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                        <div className="mt-1 text-[var(--ui-text-subtle)]">
                          {job?.document.source.name ?? base.sourceLabel}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className={cell}>
                    <span
                      data-testid={`knowledge-source-model-route-${base.id}`}
                      data-route-state={routeState}
                      className={`inline-flex max-w-full rounded-md border px-2 py-1 ${routeState === 'mismatched' ? 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]' : routeState === 'matched' ? 'border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]'}`}
                    >
                      {base.embeddingModelLabel ?? text.legacyLabel}
                    </span>
                  </td>
                  <td className={`${cell} tabular-nums`}>
                    {job
                      ? formatNumber(metrics?.chunkCount ?? job.chunks.length)
                      : '—'}
                  </td>
                  <td className={cell}>
                    {job?.updatedAt
                      ? new Intl.DateTimeFormat(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        }).format(job.updatedAt)
                      : '—'}
                  </td>
                  {moreColumns && (
                    <>
                      <td className={cell}>
                        {job
                          ? formatNumber(
                              metrics?.characterCount ??
                                job.document.text.length
                            )
                          : '—'}
                      </td>
                      <td className={cell}>
                        {job
                          ? formatNumber(
                              metrics?.pageCount ?? job.document.pages.length
                            )
                          : '—'}
                      </td>
                      <td className={cell}>
                        {job
                          ? formatSize(
                              metrics?.fileByteLength ??
                                job.document.source.byteLength
                            )
                          : '—'}
                      </td>
                      <td className={cell}>
                        {formatNumber(metrics?.ocrPageCount)}
                      </td>
                      <td className={cell}>
                        {formatDuration(metrics?.parseDurationMs)}
                      </td>
                      <td className={cell}>
                        {formatDuration(metrics?.ocrDurationMs)}
                      </td>
                      <td className={cell}>
                        {formatDuration(metrics?.chunkingDurationMs)}
                      </td>
                      <td className={cell}>
                        {formatDuration(metrics?.embeddingDurationMs)}
                      </td>
                      <td className={cell}>
                        {formatDuration(
                          metrics?.collectionInitializationDurationMs
                        )}
                      </td>
                      <td className={cell}>
                        {formatDuration(metrics?.qdrantWriteDurationMs)}
                      </td>
                      <td className={cell}>
                        {formatDuration(metrics?.indexingDurationMs)}
                      </td>
                      <td className={cell}>
                        {usage
                          ? ([
                              usage.inputTokens !== undefined
                                ? `${formatNumber(usage.inputTokens)} tokens`
                                : '',
                              usage.characters !== undefined
                                ? `${formatNumber(usage.characters)} chars`
                                : '',
                              usage.requests !== undefined
                                ? `${formatNumber(usage.requests)} requests`
                                : '',
                            ]
                              .filter(Boolean)
                              .join(' · ') || '—') +
                            (metrics?.embeddingUsageIncomplete
                              ? ` · ${sourceText('partialUsage', 'Partial')}`
                              : '')
                          : '—'}
                      </td>
                    </>
                  )}
                  <td className="sticky right-0 z-10 border-b border-l border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-4 py-3">
                    <button
                      type="button"
                      data-testid={`knowledge-base-delete-${base.id}`}
                      aria-label={`${text.deleteLabel}: ${base.name}`}
                      title={text.deleteLabel}
                      disabled={base.isDefault}
                      onClick={() => setDeleting(base)}
                      style={{ color: 'var(--ui-status-error)' }}
                      className="rounded p-1.5 hover:bg-[var(--ui-surface-raised)] disabled:opacity-40"
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Modal
        isOpen={!!deleting}
        title={sourceText('deleteTitle', 'Delete source?')}
        ariaLabel={sourceText('deleteTitle', 'Delete source?')}
        closeLabel={sourceText('close', 'Close')}
        size="compact"
        mountScope="window"
        onClose={() => setDeleting(null)}
      >
        <div className="space-y-4 text-sm text-[var(--ui-text-secondary)]">
          <p>
            {sourceText(
              'deleteDescription',
              'This cannot be undone. Reimporting requires vectorization and may incur charges depending on the selected model.'
            )}
          </p>
          <div className="flex justify-end gap-2">
            <UtilityActionButton
              variant="secondary"
              onClick={() => setDeleting(null)}
            >
              {sourceText('cancel', 'Cancel')}
            </UtilityActionButton>
            <button
              type="button"
              data-testid="knowledge-source-confirm-delete"
              onClick={() => {
                if (deleting) onRemove(deleting.id);
                setDeleting(null);
              }}
              className="rounded-md px-3 py-2 text-sm font-medium"
              style={{
                color: 'var(--ui-status-error)',
                border: '1px solid var(--ui-status-error)',
              }}
            >
              {text.deleteLabel}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
