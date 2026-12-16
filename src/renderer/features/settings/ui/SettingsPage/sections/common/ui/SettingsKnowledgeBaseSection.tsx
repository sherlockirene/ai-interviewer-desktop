import { translateI18nText } from 'i18n/proxyText';
// 中文：设置页知识库管理与多文件导入的生产入口组件。
import type * as React from 'react';
import { useState } from 'react';
import type { KnowledgeDocumentImportControl } from 'renderer/application/domain/documents/knowledgeImportViewTypes';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';
import { SettingsBehaviorMemory } from '../../behavior/ui/SettingsBehaviorMemory';
import {
  KnowledgeImportPanel,
  type KnowledgeImportPanelText,
} from './KnowledgeImportPanel';
import { KnowledgeSourceTable } from './KnowledgeSourceTable';
import type {
  KnowledgeBaseListItem,
  SettingsKnowledgeBaseText,
} from './knowledgeBaseSectionTypes';
import { createKnowledgeSourceJobsResolver } from './knowledgeSourceJobs';

export type {
  KnowledgeBaseDocumentStatsText,
  KnowledgeBaseListItem,
  SettingsKnowledgeBaseText,
} from './knowledgeBaseSectionTypes';

/** 中文：旧库沿用可用状态；新库需整批入库就绪后才进入可用列表。 */
const isKnowledgeBaseAvailable = (base: KnowledgeBaseListItem): boolean =>
  base.indexingStatus === undefined || base.indexingStatus === 'ready';

/** 中文：知识库管理页只消费设置视图、导入快照和显式动作。 */
export interface SettingsKnowledgeBaseSectionProps {
  /** 中文：渐进式设置页已提供区域标题时省略重复主标题。 */
  progressiveDisclosure?: boolean;
  /** 中文：本页所需的完整静态文案。 */
  text: SettingsKnowledgeBaseText;
  /** 中文：可选的记忆行为设置区。 */
  memoryPanel?: React.ComponentProps<typeof SettingsBehaviorMemory>;
  /** 中文：每张卡片的知识库数据。 */
  knowledgeBases: KnowledgeBaseListItem[];
  /** 中文：切换指定库是否参与检索。 */
  onToggleSearchEnabled: (id: string, enabled: boolean) => void;
  /** 中文：移除指定知识库。 */
  onRemoveKnowledgeBase: (id: string) => void;
  /** 中文：更新指定知识库名称。 */
  onUpdateKnowledgeBaseName: (id: string, name: string) => void;
  /** 中文：将同一批文件导入同一个新库或指定已有库。 */
  onImportFiles: (input: {
    /** 中文：创建新库时使用的名称；追加时忽略。 */
    name: string;
    /** 中文：一次拖入或选择的一批文件。 */
    files: File[];
    /** 中文：可选的已有库身份。 */
    targetKnowledgeBaseId?: string;
  }) => void;
  /** 中文：文件解析、预览和索引任务的 Application 快照与动作。 */
  knowledgeImport?: KnowledgeDocumentImportControl;
  /** 中文：可选注入知识导入的处理文案，缺省使用正式设置文案。 */
  knowledgeImportText?: KnowledgeImportPanelText;
}

/** 中文：管理知识库卡片、逐文件统计和共享导入任务。 */
export const SettingsKnowledgeBaseSection = ({
  progressiveDisclosure = false,
  text,
  memoryPanel,
  knowledgeBases,
  onToggleSearchEnabled,
  onRemoveKnowledgeBase,
  onUpdateKnowledgeBaseName,
  onImportFiles,
  knowledgeImport,
  knowledgeImportText,
}: SettingsKnowledgeBaseSectionProps) => {
  const availableKnowledgeBases = knowledgeBases.filter(
    isKnowledgeBaseAvailable
  );
  const [moreColumns, setMoreColumns] = useState(false);
  const jobs = knowledgeImport?.state.jobs ?? [];
  const activeItems = knowledgeImport?.state.items ?? [];
  const jobsForSource = createKnowledgeSourceJobsResolver(jobs);

  return (
    <section className="space-y-6">
      {!progressiveDisclosure ? <GroupTitle title={text.heading} /> : null}
      {memoryPanel ? (
        <div data-settings-memory-section>
          <SettingsBehaviorMemory {...memoryPanel} />
        </div>
      ) : null}

      <section data-testid="knowledge-base-list-region" className="space-y-3">
        <div
          data-testid="knowledge-base-list-header"
          className="flex flex-wrap items-end justify-between gap-3"
        >
          <GroupTitle title={text.listHeading} description={text.listHelper} />
          {availableKnowledgeBases.length > 0 ? (
            <button
              type="button"
              data-testid="knowledge-source-more-columns"
              aria-expanded={moreColumns}
              onClick={() => setMoreColumns(value => !value)}
              className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-xs text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)]"
            >
              {translateI18nText(
                'settings',
                `page.knowledgeBase.sourceTable.${moreColumns ? 'less' : 'more'}`,
                moreColumns ? 'Hide extra columns' : 'Show more columns'
              )}
            </button>
          ) : null}
        </div>
        {progressiveDisclosure && availableKnowledgeBases.length === 0 ? (
          <p
            data-testid="knowledge-base-empty"
            className="py-2 text-sm text-muted-foreground"
          >
            {SETTINGS_PAGE_TEXT.progressive.emptyKnowledgeBase}
          </p>
        ) : null}
        {availableKnowledgeBases.length > 0 && (
          <KnowledgeSourceTable
            bases={availableKnowledgeBases}
            moreColumns={moreColumns}
            jobsForSource={jobsForSource}
            hasPendingImport={base =>
              activeItems.some(item => item.knowledgeBaseId === base.id) ||
              jobs.some(
                job => job.knowledgeBaseId === base.id && job.status !== 'ready'
              )
            }
            text={text}
            onToggle={onToggleSearchEnabled}
            onRemove={onRemoveKnowledgeBase}
            onRename={onUpdateKnowledgeBaseName}
          />
        )}
      </section>

      <KnowledgeImportPanel
        control={knowledgeImport}
        text={
          knowledgeImportText ?? SETTINGS_PAGE_TEXT.knowledgeBase.documentImport
        }
        knowledgeBases={availableKnowledgeBases
          .filter(base => base.canAppend)
          .map(({ id, name }) => ({ id, name }))}
        form={{
          heading: text.importHeading,
          helper: text.importHelper,
          nameLabel: text.importNameLabel,
          namePlaceholder: text.importNamePlaceholder,
          startImport: text.startImportLabel,
        }}
        onImportFiles={onImportFiles}
      />
    </section>
  );
};
