// Tests for stable Knowledge Base settings selectors used by E2E.
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  SettingsKnowledgeBaseSection,
  type SettingsKnowledgeBaseText,
} from '../sections/common/ui/SettingsKnowledgeBaseSection';

const text: SettingsKnowledgeBaseText = {
  heading: 'Knowledge Base',
  description: 'Manage memory',
  listHeading: 'Available knowledge bases',
  listHelper: 'Choose searchable bases',
  nameLabel: 'Name',
  sourceLabel: 'Source',
  searchLabel: 'Use for search',
  deleteLabel: 'Delete',
  importHeading: 'Import',
  importHelper: 'Import a file',
  importNameLabel: 'Knowledge base name',
  importNamePlaceholder: 'Name',
  importButtonLabel: 'Choose file and import',
  startImportLabel: 'Start import',
  embeddingColumn: 'Embedding Model',
  legacyLabel: '(Legacy)',
  mismatchTooltip: 'This knowledge base was created with a different provider. Switch back to the corresponding model.',
  documentsSummary: (count, characters, chunks) => `${count} documents · ${characters} characters · ${chunks} chunks`,
  expandDocuments: 'Show file details',
  collapseDocuments: 'Hide file details',
  documentStats: {
    processingHeading: 'Processing time',
    pages: count => `${count} pages`,
    fileSize: size => size,
    ocrPages: count => `${count} OCR pages`,
    parse: duration => `Parse ${duration} ms`,
    ocr: duration => `OCR ${duration} ms`,
    chunking: duration => `Chunking ${duration} ms`,
    embedding: duration => `Embedding ${duration} ms`,
    collectionInitialization: duration => `Collection initialization ${duration} ms`,
    qdrant: duration => `Qdrant ${duration} ms`,
    indexing: duration => `Indexing ${duration} ms`,
    embeddingUsage: summary => `Embedding usage: ${summary}`,
    embeddingUsageUnavailable: 'Usage not reported by provider',
    historyUnavailable: 'Historical timings unavailable',
  },
};

describe('SettingsKnowledgeBaseSection', () => {
  afterEach(() => {
    cleanup();
  });

  it('exposes stable selectors for knowledge base rows and import controls', () => {
    render(
      <SettingsKnowledgeBaseSection
        text={text}
        knowledgeBases={[
          {
            id: 'kb-1',
            name: 'Interview KB',
            sourceLabel: 'file',
            searchEnabled: true,
            isDefault: false,
          },
        ]}
        onToggleSearchEnabled={vi.fn()}
        onRemoveKnowledgeBase={vi.fn()}
        onUpdateKnowledgeBaseName={vi.fn()}
        onImportFiles={vi.fn()}
      />
    );

    const row = screen.getByTestId('knowledge-base-row-kb-1');
    expect(within(row).getByText('Interview KB')).toBeInTheDocument();
    expect(within(row).getByTestId('knowledge-base-search-checkbox')).toBeChecked();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByTestId('knowledge-import-region')).not.toHaveAttribute(
      'data-settings-module-card',
      'knowledge-import'
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Import' })).toBeInTheDocument();
    expect(screen.getByTestId('knowledge-import-content')).not.toHaveAttribute(
      'data-settings-module-card'
    );

    expect(document.querySelector('[data-dropzone]')).toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toHaveAttribute('multiple');
    expect(screen.queryByTestId('knowledge-base-import-target')).toBeNull();
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [new File(['notes'], 'notes.md')] },
    });
    expect(screen.queryByTestId('knowledge-base-import-name-input')).toBeNull();
    expect(screen.queryByTestId('knowledge-base-import-target')).toBeNull();
  });

  it('将资料标题说明与更多列操作放在同一行', () => {
    render(
      <SettingsKnowledgeBaseSection
        text={text}
        knowledgeBases={[
          {
            id: 'kb-layout',
            name: 'Interview KB',
            sourceLabel: 'file',
            searchEnabled: true,
            isDefault: false,
          },
        ]}
        onToggleSearchEnabled={vi.fn()}
        onRemoveKnowledgeBase={vi.fn()}
        onUpdateKnowledgeBaseName={vi.fn()}
        onImportFiles={vi.fn()}
      />
    );

    const header = screen.getByTestId('knowledge-base-list-header');
    expect(header).toHaveClass('flex', 'justify-between');
    expect(within(header).getByRole('heading', { name: text.listHeading })).toBeInTheDocument();
    expect(within(header).getByText(text.listHelper)).toBeInTheDocument();
    expect(within(header).getByTestId('knowledge-source-more-columns')).toBeInTheDocument();
  });

  it('每个资料独立成行，删除须二次确认', () => {
    const onRemoveKnowledgeBase = vi.fn();
    render(
      <SettingsKnowledgeBaseSection
        text={text}
        knowledgeBases={[
          {
            id: 'kb-one',
            name: 'First library',
            sourceLabel: 'Imported file',
            searchEnabled: true,
            isDefault: false,
          },
          {
            id: 'kb-two',
            name: 'Second library',
            sourceLabel: 'Imported file',
            searchEnabled: false,
            isDefault: false,
          },
        ]}
        onToggleSearchEnabled={vi.fn()}
        onRemoveKnowledgeBase={onRemoveKnowledgeBase}
        onUpdateKnowledgeBaseName={vi.fn()}
        onImportFiles={vi.fn()}
      />
    );

    const first = screen.getByTestId('knowledge-base-row-kb-one');
    const second = screen.getByTestId('knowledge-base-row-kb-two');
    expect(within(first).getByTestId('knowledge-base-delete-kb-one')).toBeEnabled();
    expect(within(second).getByTestId('knowledge-base-delete-kb-two')).toBeEnabled();
    fireEvent.click(within(first).getByTestId('knowledge-base-delete-kb-one'));
    expect(onRemoveKnowledgeBase).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('knowledge-source-confirm-delete'));
    expect(onRemoveKnowledgeBase).toHaveBeenCalledExactlyOnceWith('kb-one');
  });

  it('新库未完成整批入库前不提前显示在可用知识库列表', () => {
    render(
      <SettingsKnowledgeBaseSection
        text={text}
        knowledgeBases={[
          {
            id: 'kb-importing',
            name: '正在导入',
            sourceLabel: 'Imported files',
            searchEnabled: false,
            indexingStatus: 'indexing',
            isDefault: false,
          },
          {
            id: 'kb-ready',
            name: 'Ready library',
            sourceLabel: 'Imported files',
            searchEnabled: true,
            indexingStatus: 'ready',
            isDefault: false,
          },
        ]}
        onToggleSearchEnabled={vi.fn()}
        onRemoveKnowledgeBase={vi.fn()}
        onUpdateKnowledgeBaseName={vi.fn()}
        onImportFiles={vi.fn()}
      />
    );

    expect(screen.queryByTestId('knowledge-base-row-kb-importing')).toBeNull();
    expect(screen.getByTestId('knowledge-base-row-kb-ready')).toBeInTheDocument();
  });
});
