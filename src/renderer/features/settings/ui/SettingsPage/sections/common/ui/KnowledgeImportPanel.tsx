import { translateI18nText } from 'i18n/proxyText';
import { useCallback, useState } from 'react';
// 中文：知识导入面板只处理文件入口与目标选择，任务状态由逐文件卡片展示。
import type {
  KnowledgeDocumentImportControl,
  KnowledgeDocumentImportViewState,
  KnowledgeImportQueueItem,
} from 'renderer/application/domain/documents/knowledgeImportViewTypes';
import { resolveEmbeddingProviderLabel } from 'renderer/features/settings/model/embeddingProviderLabel';
import {
  DocumentFileInput,
  type DocumentFileInputText,
} from 'renderer/shared/ui/documents/DocumentFileInput';
import type { DocumentImportStatusText } from 'renderer/shared/ui/documents/DocumentImportStatus';
import { UtilityActionButton } from 'renderer/shared/ui/primitives/UtilityActionButton';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import { KnowledgeImportQueueItemCard } from './KnowledgeImportQueueItemCard';
import { resolveKnowledgeImportName } from './knowledgeImportName';
import { getReadyKnowledgeImportRoutes } from './knowledgeImportRoutes';

/** 中文：知识导入状态、确认动作和目标选项的显示文案。 */
export interface KnowledgeImportPanelText {
  /** 中文：文件选择/拖放的共享文案。 */
  file: DocumentFileInputText;
  /** 中文：文件解析/OCR 状态和动作文案。 */
  status: DocumentImportStatusText;
  /** 中文：正文预览与显式确认文案。 */
  preview: {
    /** 中文：正文预览区的标题。 */
    heading: string;
    /** 中文：展开正文动作。 */
    expand: string;
    /** 中文：收起正文动作。 */
    collapse: string;
    /** 中文：确认当前文件并开始向量化。 */
    confirm: string;
    /** 中文：外部服务可能收费及上传正文的提示。 */
    billingNotice?: string;
    /** 中文：一次确认所有等待外部服务识别的文件。 */
    batchOcr?: string;
    /** 中文：Embedding 模型不可用时的提示。 */
    modelUnavailable: string;
    /** 中文：重新读取配置并准备分块，不会开始向量化。 */
    recheckModel?: string;
    /** 中文：正文字符数格式化函数。 */
    characters: (count: number) => string;
  };
  /** 中文：任务列表与文件目标展示文案。 */
  destination: {
    /** 中文：批次目标选择字段标签。 */
    label: string;
    /** 中文：将整批文件归入一个新知识库的选项。 */
    newKnowledgeBase: string;
    /** 中文：已有知识库目标字段标签。 */
    targetLabel: string;
    /** 中文：开始导入前已选择、尚未提交的一批文件标题。 */
    selectedFilesHeading: string;
    /** 中文：当前待处理文件列表标题。 */
    queueHeading: string;
    /** 中文：多文件批次未填写名称时使用的默认库名。 */
    defaultKnowledgeBaseName: string;
  };
  /** 中文：索引任务状态、真实分块进度与操作文案。 */
  job: {
    /** 中文：各持久化索引状态对应的本地化文案。 */
    status: Record<KnowledgeImportJob['status'], string>;
    /** 中文：已确认分块数和总分块数格式化函数。 */
    progress: (acknowledged: number, total: number) => string;
    /** 中文：重试失败分块的按钮文案。 */
    retry: string;
    /** 中文：暂停分块写入的按钮文案。 */
    pause: string;
    /** 中文：恢复分块写入的按钮文案。 */
    resume: string;
    /** 中文：取消分块写入的按钮文案。 */
    cancel: string;
  };
}

/** 中文：整批导入目标下拉框中的一个可选知识库。 */
export interface KnowledgeImportTargetOption {
  /** 中文：稳定知识库身份。 */
  id: string;
  /** 中文：下拉框中显示的库名称。 */
  name: string;
}

/** 中文：面板只接受设置 ViewState、目标知识库列表与用户动作。 */
export interface KnowledgeImportPanelProps {
  /** 中文：导入面板的状态和控件文案。 */
  text: KnowledgeImportPanelText;
  /** 中文：Application 提供的逐文件处理状态和动作；无状态时仅用于表单展示。 */
  control?: KnowledgeDocumentImportControl;
  /** 中文：可以作为整批追加目标的知识库。 */
  knowledgeBases: KnowledgeImportTargetOption[];
  /** 中文：标题、名称输入与显式启动批次的文案。 */
  form: {
    /** 中文：导入区域标题。 */
    heading: string;
    /** 中文：导入区域说明。 */
    helper: string;
    /** 中文：新建知识库名称字段标签。 */
    nameLabel: string;
    /** 中文：新建知识库名称输入占位文案。 */
    namePlaceholder: string;
    /** 中文：显式开始处理整批文件的动作文案。 */
    startImport: string;
  };
  /** 中文：同一批文件使用同一个新库或已有库目标。 */
  onImportFiles: (input: {
    /** 中文：新建知识库名称；选择已有库时为空字符串。 */
    name: string;
    /** 中文：同一次拖放或选择得到的文件清单。 */
    files: File[];
    /** 中文：可选的已有知识库身份。 */
    targetKnowledgeBaseId?: string;
  }) => void;
}

/** 中文：兼容旧版故事与预览状态，正式运行时由 Application 发布逐文件项。 */
const resolveQueueItems = (
  state: KnowledgeDocumentImportViewState | undefined
): KnowledgeImportQueueItem[] => {
  if (!state) return [];
  if (state.items) return state.items;
  const pendingJobs = state.jobs.filter(job => job.status !== 'ready');
  if (pendingJobs.length) {
    return pendingJobs.map(job => ({
      id: job.id,
      fileName: job.document.source.name,
      knowledgeBaseId: job.knowledgeBaseId,
      knowledgeBaseName: state.preview?.name ?? job.document.source.name,
      fileImport:
        pendingJobs.length === 1
          ? state.fileImport
          : { phase: 'preview', fileName: job.document.source.name },
      preview:
        state.preview?.documentId === job.document.id
          ? state.preview
          : {
              name: job.document.source.name,
              documentId: job.document.id,
              text: job.document.text,
              source: job.embedding.route.source,
              model: job.embedding.route.model,
              characters: job.document.text.length,
              layoutWarningPages: job.document.warnings.flatMap(warning =>
                warning.reason === 'document_layout_approximate' &&
                warning.pageNumber !== undefined
                  ? [warning.pageNumber]
                  : []
              ),
            },
      job,
    }));
  }
  if (state.preview || state.fileImport.phase !== 'idle') {
    return [
      {
        id: state.fileImport.documentId ?? 'legacy-import',
        fileName: state.fileImport.fileName ?? 'document',
        knowledgeBaseId: 'pending',
        knowledgeBaseName: state.preview?.name ?? '',
        fileImport: state.fileImport,
        ...(state.preview ? { preview: state.preview } : {}),
        ...(state.preparingPreview ? { preparingPreview: true } : {}),
      },
    ];
  }
  return [];
};

/** 中文：空闲时保留轻量拖拽区；有文件时拖拽区和任务队列共用一个工作区卡片。 */
export const KnowledgeImportPanel = ({
  text,
  control,
  knowledgeBases,
  form,
  onImportFiles,
}: KnowledgeImportPanelProps) => {
  const [dirtyItems, setDirtyItems] = useState<Set<string>>(() => new Set());
  const onDirtyChange = useCallback(
    (id: string, dirty: boolean) =>
      setDirtyItems(current => {
        if (current.has(id) === dirty) return current;
        const next = new Set(current);
        if (dirty) next.add(id);
        else next.delete(id);
        return next;
      }),
    []
  );
  const items = resolveQueueItems(control?.state);
  const routes = getReadyKnowledgeImportRoutes(items);
  const waitingOcrItems = items.filter(
    item =>
      item.fileImport.phase === 'waiting_ocr' &&
      item.fileImport.ocrSource &&
      item.fileImport.ocrSource !== 'local'
  );
  const readyItems = items.filter(
    item =>
      item.preview &&
      !item.preparingPreview &&
      item.fileImport.phase === 'preview' &&
      item.job?.status === 'awaiting_confirmation' &&
      !item.job.deletionPending
  );

  /** 中文：选择文件立即开始解析；费用确认仍在后续任务中进行。 */
  const handleFilesSelected = (files: File[]) => {
    if (!files.length) return;
    onImportFiles({
      name:
        resolveKnowledgeImportName('', files[0]?.name ?? '') ||
        text.destination.defaultKnowledgeBaseName,
      files,
    });
  };

  return (
    <section data-testid="knowledge-import-region" className="space-y-3">
      <GroupTitle title={form.heading} description={form.helper} />
      <div
        data-testid="knowledge-import-content"
        data-settings-module-card={
          items.length > 0 ? 'knowledge-import-active' : undefined
        }
        className="space-y-3"
      >
        <div data-testid="knowledge-base-import-dropzone">
          <DocumentFileInput
            multiple
            text={text.file}
            onFilesSelected={handleFilesSelected}
          />
        </div>
        {items.length && control ? (
          <section
            className="space-y-2"
            aria-label={text.destination.queueHeading}
          >
            <h4 className="text-xs font-medium text-[var(--ui-text-secondary)]">
              {text.destination.queueHeading}
            </h4>
            <ul
              data-testid="knowledge-import-queue"
              className="divide-y divide-[var(--ui-border)]"
            >
              {items.map(item => (
                <li key={item.id}>
                  <KnowledgeImportQueueItemCard
                    item={item}
                    control={control}
                    text={text}
                    onDirtyChange={onDirtyChange}
                  />
                </li>
              ))}
            </ul>
            {waitingOcrItems.length > 1 && text.preview.batchOcr ? (
              <div className="flex justify-end">
                <UtilityActionButton
                  variant="secondary"
                  onClick={() => {
                    for (const item of waitingOcrItems)
                      void control.continueOcr(item.id);
                  }}
                >
                  {text.preview.batchOcr}
                </UtilityActionButton>
              </div>
            ) : null}
            <div
              data-testid="knowledge-import-actions"
              className="flex flex-wrap items-center justify-end gap-3"
            >
              {readyItems.some(item => item.preview?.source !== 'local') &&
              text.preview.billingNotice ? (
                <p className="mr-auto min-w-48 flex-1 text-xs leading-4 text-[var(--ui-text-secondary)]">
                  {text.preview.billingNotice}
                </p>
              ) : null}
              {routes.map(route => (
                <div
                  key={JSON.stringify([
                    route.providerId,
                    route.model,
                    route.source,
                  ])}
                  data-testid="knowledge-import-route"
                  className="flex flex-wrap items-center gap-1.5"
                  title={route.itemIds
                    .map(
                      id => items.find(item => item.id === id)?.fileName ?? id
                    )
                    .join(', ')}
                >
                  <span className="mr-0.5 text-xs text-[var(--ui-text-secondary)]">
                    {translateI18nText(
                      'settings',
                      'page.knowledgeBase.sourceTable.indexUsing',
                      'Index using'
                    )}
                  </span>
                  <span
                    data-knowledge-route-tag="provider"
                    className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-0.5 text-xs text-[var(--ui-text-secondary)]"
                  >
                    {resolveEmbeddingProviderLabel(route.providerId)}
                  </span>
                  <span
                    data-knowledge-route-tag="model"
                    className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-0.5 text-xs text-[var(--ui-text-secondary)]"
                  >
                    {route.model}
                  </span>
                  <span
                    data-knowledge-route-tag="source"
                    className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-0.5 text-xs text-[var(--ui-text-secondary)]"
                  >
                    {text.status.source[route.source]}
                  </span>
                  {routes.length > 1 ? (
                    <span className="text-xs text-[var(--ui-text-subtle)]">
                      ({route.itemIds.length})
                    </span>
                  ) : null}
                </div>
              ))}
              <UtilityActionButton
                variant="primary"
                disabled={
                  !readyItems.length ||
                  readyItems.some(item => dirtyItems.has(item.id))
                }
                onClick={() => {
                  for (const item of readyItems) void control.confirm(item.id);
                }}
              >
                {text.preview.confirm}
              </UtilityActionButton>
            </div>
          </section>
        ) : null}
      </div>
    </section>
  );
};
