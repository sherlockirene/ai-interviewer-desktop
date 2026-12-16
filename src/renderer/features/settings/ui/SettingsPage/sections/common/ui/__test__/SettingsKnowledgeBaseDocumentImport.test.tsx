// @vitest-environment jsdom
// 中文：知识导入设置 UI 只触发显式动作，并展示共享解析和真实索引状态。
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import { SettingsKnowledgeBaseSection, type SettingsKnowledgeBaseSectionProps } from '../SettingsKnowledgeBaseSection';
import {
  makeControl,
  makeJob,
  renderSettings,
  settingsKnowledgeBaseText,
} from './knowledgeImportSettingsFixtures';

afterEach(() => cleanup());

describe('知识文档导入设置 UI', () => {
  it('资料区与导入区标题、说明位于内容卡片之外', () => {
    renderSettings(makeControl(), [{ id: 'source', name: '资料', sourceLabel: 'Imported file', searchEnabled: true, isDefault: false }]);
    const listHeading = screen.getByRole('heading', { name: 'Available knowledge bases' });
    const importHeading = screen.getByRole('heading', { name: 'Import' });
    expect(listHeading.closest('[data-settings-module-card]')).toBeNull();
    expect(importHeading.closest('[data-settings-module-card]')).toBeNull();
    expect(screen.getByTestId('knowledge-import-content')).not.toHaveAttribute(
      'data-settings-module-card'
    );
  });

  it('提供方只返回部分用量时在统计列标注不完整', () => {
    const job = { ...makeJob('ready', ['acknowledged']), knowledgeBaseId: 'source', metrics: { embeddingUsage: { inputTokens: 3 }, embeddingUsageIncomplete: true } };
    renderSettings(makeControl({ state: { fileImport: { phase: 'idle' }, jobs: [job] } }), [{ id: 'source', name: '资料', sourceLabel: 'Imported file', searchEnabled: true, isDefault: false }]);
    fireEvent.click(screen.getByTestId('knowledge-source-more-columns'));
    expect(screen.getByText(/3 tokens.*部分已报告|3 tokens.*Partially reported/)).toBeInTheDocument();
  });
  it('索引失败时展示已知的失败阶段，仍可重试', () => {
    const job = { ...makeJob('failed', ['failed']), reason: 'embedding_failed' as const };
    const control = makeControl({ state: { fileImport: { phase: 'idle' }, jobs: [job] } });
    renderSettings(control);
    expect(screen.getByText(/Embedding 生成失败|Embedding generation failed/)).toBeInTheDocument();
    const item = screen.getByTestId('knowledge-import-item-import-job-1');
    expect(item.querySelector('[data-document-file-status]')).toHaveTextContent(/Embedding generation failed/);
    expect(within(item).getAllByText(/Embedding generation failed/)).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Retry failed chunks/ })).toBeEnabled();
  });
  it('正文保存失败时保留草稿并继续阻止入库', async () => {
    const job = makeJob('awaiting_confirmation', ['pending']);
    const item = { id: 'failed-edit', fileName: 'notes.md', knowledgeBaseId: 'kb', knowledgeBaseName: 'notes', fileImport: { phase: 'preview' as const }, preview: { name: 'notes', text: '原文', source: 'byok', model: 'model', characters: 2, pages: [{ pageNumber: 1, text: '原文', contentFormat: 'markdown' as const }] }, job };
    const control = makeControl({ editPage: vi.fn().mockResolvedValue(false), state: { fileImport: { phase: 'idle' }, jobs: [job], items: [item] } });
    renderSettings(control);
    fireEvent.change(screen.getByTestId('knowledge-inline-editor'), { target: { value: '待保存内容' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId('knowledge-save-inline'));
    });
    await vi.waitFor(() => expect(control.editPage).toHaveBeenCalledOnce());
    expect(screen.getByTestId('knowledge-inline-editor')).toHaveValue('待保存内容');
    expect(screen.getByRole('button', { name: 'Confirm and index' })).toBeDisabled();
  });
  it('模型不匹配时检索选项禁用且不显示已选，保留配置供切回模型后恢复', () => {
    renderSettings(makeControl(), [{ id: 'mismatch', name: '资料', sourceLabel: 'Imported file', searchEnabled: true, isDefault: false, isMismatched: true, mismatchProviderLabel: 'Other' }]);
    const checkbox = screen.getByTestId('knowledge-base-search-checkbox');
    expect(checkbox).toBeDisabled();
    expect(checkbox).not.toBeChecked();
    expect(screen.getByTestId('knowledge-base-row-mismatch')).toHaveAttribute('title');
    expect(screen.getByTestId('knowledge-source-model-route-mismatch')).toHaveAttribute('data-route-state', 'mismatched');
  });

  it('当前 Embedding 模型匹配的资料标签以绿色状态呈现', () => {
    renderSettings(makeControl(), [{ id: 'matched', name: '资料', sourceLabel: 'Imported file', searchEnabled: true, isDefault: false, embeddingModelLabel: 'embeddinggemma:latest', isCurrentEmbedding: true }]);
    expect(screen.getByTestId('knowledge-source-model-route-matched')).toHaveAttribute('data-route-state', 'matched');
  });
  it('正文直接按页编辑，未保存修改时不能批量入库，保存后使用当前页与文件身份', async () => {
    const job = makeJob('awaiting_confirmation', ['pending']);
    const item = { id: 'edit-file', fileName: 'notes.pdf', knowledgeBaseId: 'kb', knowledgeBaseName: 'notes', fileImport: { phase: 'preview' as const }, preview: { name: 'notes', text: '第一页\n\n第二页', source: 'byok', model: 'model', characters: 8, pages: [{ pageNumber: 1, text: '第一页', contentFormat: 'plain' as const }, { pageNumber: 2, text: '第二页', contentFormat: 'plain' as const }] }, job };
    const editPage = vi.fn().mockResolvedValue(true);
    const control = makeControl({ editPage, state: { fileImport: { phase: 'idle' }, jobs: [job], items: [item] } });
    renderSettings(control);
    const editor = screen.getByTestId('knowledge-inline-editor') as HTMLTextAreaElement;
    expect(editor).toHaveStyle({ resize: 'vertical' });
    const editorShell = screen.getByTestId('knowledge-preview-editor-shell');
    const fullscreenAction = screen.getByRole('button', { name: 'Open full editor' });
    expect(editorShell).toContainElement(editor);
    expect(editorShell).toContainElement(fullscreenAction);
    fireEvent.change(editor, { target: { value: '修改第一页' } });
    expect(screen.getByRole('button', { name: 'Confirm and index' })).toBeDisabled();
    fireEvent.click(screen.getByTestId('knowledge-discard-inline'));
    expect(editor).toHaveValue('第一页');
    fireEvent.change(editor, { target: { value: '修改第一页' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId('knowledge-save-inline'));
    });
    await vi.waitFor(() => expect(editPage).toHaveBeenCalledWith(1, '修改第一页', 'edit-file', 'plain'));
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Confirm and index' })).toBeEnabled());
    fireEvent.change(screen.getByRole('combobox', { name: /Page|页/ }), { target: { value: '2' } });
    expect(screen.getByTestId('knowledge-inline-editor')).toHaveValue('第二页');
    expect(control.confirm).not.toHaveBeenCalled();
  });

  it('文档就绪状态位于标题下方并使用成功色', () => {
    const item = { id: 'ready-preview', fileName: 'notes.md', knowledgeBaseId: 'notes', knowledgeBaseName: 'notes', fileImport: { phase: 'preview' as const }, preview: { name: 'notes', text: '正文', source: 'local', model: 'model', characters: 2 } };
    const control = makeControl({ state: { fileImport: { phase: 'idle' }, jobs: [], items: [item] } });
    renderSettings(control);
    const status = screen.getByText('Document ready');
    expect(status.closest('[data-document-file-status]')).toBeInTheDocument();
    expect(status).toHaveAttribute('data-status-tone', 'success');
  });
  it('资料表格可展开统计列，删除必须明确确认', () => {
    const control = makeControl();
    const base = { id: 'file', name: '资料', sourceLabel: 'Imported file', searchEnabled: true, isDefault: false };
    const onRemove = vi.fn();
    render(<SettingsKnowledgeBaseSection text={settingsKnowledgeBaseText} knowledgeBases={[base]} onToggleSearchEnabled={vi.fn()} onRemoveKnowledgeBase={onRemove} onUpdateKnowledgeBaseName={vi.fn()} onImportFiles={vi.fn()} knowledgeImport={control} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('knowledge-source-more-columns'));
    expect(screen.getByTestId('knowledge-source-extra-columns')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('knowledge-base-delete-file'));
    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toHaveTextContent(/向量化|vectoriz/i);
    fireEvent.click(screen.getByTestId('knowledge-source-confirm-delete'));
    expect(onRemove).toHaveBeenCalledWith('file');
  });
  it('删除未完成的资料不能参与检索，仍可重试删除', () => {
    renderSettings(makeControl(), [{ id: 'deleting', name: '资料', sourceLabel: 'Imported file', searchEnabled: false, isDefault: false, deletionPending: true }]);
    const row = screen.getByTestId('knowledge-base-row-deleting');
    expect(within(row).getByTestId('knowledge-base-search-checkbox')).toBeDisabled();
    expect(within(row).getByTestId('knowledge-base-delete-deleting')).toBeEnabled();
  });
  it('未配置模型的正文可以重新检查配置，且不会直接开始入库', () => {
    const item = { id: 'unconfigured', fileName: 'notes.md', knowledgeBaseId: 'notes', knowledgeBaseName: 'notes', fileImport: { phase: 'preview' as const }, preview: { name: 'notes', text: '正文', source: '', model: '', characters: 2 } };
    const control = makeControl({ state: { fileImport: { phase: 'idle' }, jobs: [], items: [item] } });
    renderSettings(control);
    expect(screen.getByRole('button', { name: 'Confirm and index' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Check model again' }));
    expect(control.confirm).toHaveBeenCalledOnce();
    expect(control.confirm).toHaveBeenCalledWith('unconfigured');
  });
  it('多个等待云端 OCR 的文件可一次确认识别', () => {
    const items = ['a', 'b'].map(id => ({ id, fileName: `${id}.pdf`, knowledgeBaseId: id, knowledgeBaseName: id, fileImport: { phase: 'waiting_ocr' as const, ocrSource: 'server' as const, ocrProviderName: 'Cloud' } }));
    const control = makeControl({ state: { fileImport: { phase: 'idle' }, jobs: [], items } });
    renderSettings(control);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm OCR for waiting files' }));
    expect(control.continueOcr).toHaveBeenCalledTimes(2);
    expect(control.continueOcr).toHaveBeenCalledWith('a');
    expect(control.continueOcr).toHaveBeenCalledWith('b');
  });
  it('迁移文件显示对应版本的统计而不是整个旧库的统计', () => {
    const first = { ...makeJob('ready', ['acknowledged']), id: 'first', knowledgeBaseId: 'old', documentVersion: 'v1' };
    const second = { ...makeJob('ready', ['acknowledged', 'acknowledged']), id: 'second', knowledgeBaseId: 'old', documentVersion: 'v2' };
    const knowledgeImport = makeControl({ state: { fileImport: { phase: 'idle' }, jobs: [first, second] } });
    renderSettings(knowledgeImport, [{ id: 'source-first', name: '文件一', sourceLabel: 'Imported file', searchEnabled: true, isDefault: false, searchScope: { knowledgeBaseId: 'old', documentVersion: 'v1' } }]);
    expect(within(screen.getByTestId('knowledge-base-row-source-first')).getAllByRole('cell')[3]).toHaveTextContent('1');
  });
  it('拖入文件立即交给解析任务，无需先选择目标或点击开始', () => {
    const knowledgeImport = makeControl();
    renderSettings(knowledgeImport);
    const file = new File(['notes'], 'notes.md', { type: 'text/markdown' });
    fireEvent.drop(screen.getByRole('button', { name: /Drop a document here/ }), { dataTransfer: { files: [file] } });
    expect(knowledgeImport.beginBatch).toHaveBeenCalledWith({ name: 'notes', files: [file] });
    expect(screen.queryByTestId('knowledge-base-import-target')).not.toBeInTheDocument();
  });
  it('一次确认所有已就绪文件，仍在解析的文件不触发入库', () => {
    const first = { ...makeJob('awaiting_confirmation', ['pending']), id: 'first' };
    const second = { ...makeJob('awaiting_confirmation', ['pending']), id: 'second' };
    const knowledgeImport = makeControl({ state: { fileImport: { phase: 'idle' }, jobs: [first, second] } });
    renderSettings(knowledgeImport);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and index' }));
    expect(knowledgeImport.confirm).toHaveBeenCalledTimes(2);
    expect(knowledgeImport.confirm).toHaveBeenCalledWith('first');
    expect(knowledgeImport.confirm).toHaveBeenCalledWith('second');
  });
  it('批量入库前展示外部服务费用提示', () => {
    const job = makeJob('awaiting_confirmation', ['pending']);
    const knowledgeImport = makeControl({ state: { fileImport: { phase: 'preview' }, jobs: [job] } });
    renderSettings(knowledgeImport);
    const actions = screen.getByTestId('knowledge-import-actions');
    expect(actions).toContainElement(
      screen.getByText('Selected services may charge for indexing.')
    );
    const route = within(actions).getByTestId('knowledge-import-route');
    expect(within(route).getByText(/Index using|入库使用/)).toBeInTheDocument();
    expect(
      route.querySelector('[data-knowledge-route-tag="provider"]')
    ).toHaveTextContent('Ollama');
    expect(
      route.querySelector('[data-knowledge-route-tag="model"]')
    ).toHaveTextContent('frozen-model');
    expect(
      route.querySelector('[data-knowledge-route-tag="source"]')
    ).toHaveTextContent('BYOK');
    expect(actions).toContainElement(
      screen.getByRole('button', { name: 'Confirm and index' })
    );
  });
  it('恢复的正文预览仍提示检查混合页', () => {
    const knowledgeImport = makeControl({ state: {
      fileImport: { phase: 'idle' }, jobs: [],
      preview: { name: 'Notes', text: 'content', source: 'local', model: 'model', characters: 7, layoutWarningPages: [1] },
    } });
    renderSettings(knowledgeImport);
    expect(screen.getByText('Review content and reading order: 1')).toBeInTheDocument();
  });
  it('单文件卡片只显示该份预览对应的混合页提示', () => {
    const knowledgeImport = makeControl({ state: {
      fileImport: { phase: 'preview', fileName: 'other.pdf', documentId: 'other-document', layoutWarningPages: [2] }, jobs: [],
      preview: { name: 'Notes', text: 'content', source: 'local', model: 'model', characters: 7, documentId: 'preview-document', layoutWarningPages: [1] },
    } });
    renderSettings(knowledgeImport);
    expect(screen.getByText('Review content and reading order: 1')).toBeInTheDocument();
    expect(screen.queryByText('Review content and reading order: 2')).not.toBeInTheDocument();
  });
  it('相同文档的相同核对提示只显示一次', () => {
    const knowledgeImport = makeControl({ state: {
      fileImport: { phase: 'preview', fileName: 'same.pdf', documentId: 'same-document', layoutWarningPages: [1] }, jobs: [],
      preview: { name: 'Notes', text: 'content', source: 'local', model: 'model', characters: 7, documentId: 'same-document', layoutWarningPages: [1] },
    } });
    renderSettings(knowledgeImport);
    expect(screen.getAllByText('Review content and reading order: 1')).toHaveLength(1);
  });
  it('资料行展示真实文件统计，不伪造提供方用量', () => {
    const first = makeJob('ready', ['acknowledged', 'acknowledged']);
    first.id = 'ready-one';
    first.knowledgeBaseId = 'kb-multiple';
    first.document.source.name = 'first.pdf';
    first.metrics = {
      fileByteLength: 120,
      pageCount: 3,
      ocrPageCount: 2,
      characterCount: 40,
      parseDurationMs: 8,
      ocrDurationMs: 30,
      chunkCount: 2,
      chunkingDurationMs: 3,
      embeddingDurationMs: 20,
      collectionInitializationDurationMs: 4,
      qdrantWriteDurationMs: 7,
      indexingDurationMs: 31,
    };
    const second = makeJob('ready', ['acknowledged']);
    second.id = 'ready-two';
    second.knowledgeBaseId = 'kb-multiple';
    second.document.source.name = 'second.md';
    second.document.text = 'second file text';
    second.metrics = {
      fileByteLength: 80,
      pageCount: 1,
      ocrPageCount: 0,
      characterCount: 16,
      chunkCount: 1,
      chunkingDurationMs: 2,
      embeddingDurationMs: 10,
      qdrantWriteDurationMs: 5,
      indexingDurationMs: 15,
    };
    const control = makeControl({
      state: { fileImport: { phase: 'idle' }, jobs: [first, second] },
    });

    renderSettings(control, [
      {
        id: 'kb-multiple',
        name: 'C++ interview notes',
        sourceLabel: 'Imported file',
        searchEnabled: true,
        isDefault: false,
        canAppend: true,
        searchScope: { knowledgeBaseId: 'kb-multiple', documentVersion: first.documentVersion },
      },
    ]);

    fireEvent.click(screen.getByTestId('knowledge-source-more-columns'));
    expect(screen.getByText('first.pdf')).toBeInTheDocument();
    expect(screen.getByText('20 ms')).toBeInTheDocument();
    expect(screen.getByText('7 ms')).toBeInTheDocument();
    expect(screen.getByTestId('knowledge-import-content')).not.toHaveAttribute(
      'data-settings-module-card'
    );
    expect(screen.getByTestId('knowledge-import-region')).not.toHaveClass(
      'border-t'
    );
  });

  it('解析中的每个文件只显示一个卡片且扩展名留在图标安全边界内', () => {
    const knowledgeImport = makeControl({
      state: {
        fileImport: { phase: 'idle' },
        jobs: [],
        items: [
          {
            id: 'one',
            fileName: 'one.pdf',
            knowledgeBaseId: 'kb-one',
            knowledgeBaseName: 'one',
            fileImport: { phase: 'parsing', fileName: 'one.pdf' },
          },
          {
            id: 'two',
            fileName: 'two.md',
            knowledgeBaseId: 'kb-two',
            knowledgeBaseName: 'two',
            fileImport: { phase: 'parsing', fileName: 'two.md' },
          },
        ],
      },
    });
    renderSettings(knowledgeImport);
    const first = screen.getByTestId('knowledge-import-item-one');
    const second = screen.getByTestId('knowledge-import-item-two');
    const importSurface = screen.getByTestId('knowledge-import-content');

    expect(importSurface).toHaveAttribute(
      'data-settings-module-card',
      'knowledge-import-active'
    );
    expect(importSurface).toContainElement(
      screen.getByTestId('knowledge-base-import-dropzone')
    );
    expect(importSurface).toContainElement(
      screen.getByTestId('knowledge-import-queue')
    );
    expect(screen.getByTestId('knowledge-import-queue')).toHaveClass('divide-y');
    expect(first.querySelectorAll('[data-testid="document-file-card"]')).toHaveLength(1);
    expect(second.querySelectorAll('[data-testid="document-file-card"]')).toHaveLength(1);
    expect(
      within(first).getByTestId('document-file-card')
    ).not.toHaveClass('rounded-lg', 'border', 'bg-[var(--ui-surface)]');
    const extension = within(first).getByText('PDF');
    expect(extension.parentElement).not.toHaveClass('absolute');
    expect(extension.parentElement).toHaveClass('h-9', 'w-9', 'p-1');
    expect(within(first).getByTestId('document-file-card')).toHaveClass(
      'py-2'
    );
  });

  it('单文件批次在名称为空时使用文件名作为新库名称', () => {
    const onImportFiles = vi.fn();
    render(<SettingsKnowledgeBaseSection text={settingsKnowledgeBaseText}
      knowledgeBases={[]} onToggleSearchEnabled={vi.fn()}
      onRemoveKnowledgeBase={vi.fn()} onUpdateKnowledgeBaseName={vi.fn()}
      onImportFiles={onImportFiles} />);
    const file = new File(['notes'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    });
    expect(onImportFiles).toHaveBeenCalledExactlyOnceWith({ name: 'notes', files: [file] });
  });

  it('在 OCR 等待状态明确展示确认来源后的继续动作', () => {
    const knowledgeImport = makeControl({
      state: {
        fileImport: {
          phase: 'waiting_ocr',
          fileName: 'scan.pdf',
          ocrSource: 'local',
          ocrProviderName: 'Tesseract',
        },
        jobs: [],
      },
    });
    renderSettings(knowledgeImport);

    expect(screen.getByText('Tesseract · Local')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue OCR' }));
    expect(knowledgeImport.continueOcr).toHaveBeenCalledTimes(1);
  });

  it('乱码重试要求用户显式选择 GB18030', () => {
    const knowledgeImport = makeControl({
      state: {
        fileImport: {
          phase: 'failed',
          fileName: 'notes.txt',
          errorReason: 'document_encoding_required',
          encoding: 'utf-8',
        },
        jobs: [],
      },
    });
    renderSettings(knowledgeImport);

    fireEvent.change(screen.getByRole('combobox', { name: 'Text encoding' }), {
      target: { value: 'gb18030' },
    });
    expect(knowledgeImport.retryFile).toHaveBeenCalledWith('gb18030', 'legacy-import');
  });

  it('部分页面失败时需显式接受，不能自动确认文档', () => {
    const knowledgeImport = makeControl({
      state: {
        fileImport: {
          phase: 'partial',
          fileName: 'scan.pdf',
          completedPages: 2,
          totalPages: 3,
          failedPages: [3],
        },
        jobs: [],
      },
    });
    renderSettings(knowledgeImport);

    expect(screen.getByText('Failed pages: 3')).toBeInTheDocument();
    expect(knowledgeImport.confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Accept partial document' }));
    expect(knowledgeImport.acceptPartial).toHaveBeenCalledTimes(1);
    expect(knowledgeImport.confirm).not.toHaveBeenCalled();
  });

  it('正文预览默认显示，拖拽区保持固定，用户确认后才启动索引', () => {
    const fixture = knowledgePrepareFixture();
    const knowledgeImport = makeControl({
      state: {
        fileImport: { phase: 'preview' },
        preview: {
          name: 'Interview notes',
          text: fixture.document.text,
          source: 'BYOK',
          model: 'frozen-model',
          characters: fixture.document.text.length,
        },
        jobs: [makeJob('awaiting_confirmation', ['pending', 'pending'])],
      },
    });
    const { container } = renderSettings(knowledgeImport);

    expect(container.querySelector('[data-dropzone]')).not.toHaveAttribute(
      'data-dropzone-compact'
    );
    expect(screen.getByTestId('knowledge-inline-editor')).toHaveValue(fixture.document.text);
    const preview = screen
      .getByTestId('knowledge-inline-editor')
      .closest('[data-knowledge-import-preview]');
    expect(
      preview?.querySelector(':scope > div.flex.flex-wrap.items-center.justify-between')
    ).toBeNull();
    expect(knowledgeImport.confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and index' }));
    expect(knowledgeImport.confirm).toHaveBeenCalledTimes(1);
  });

  it('替换清单准备中或页 OCR 运行时禁用旧预览的入库确认', () => {
    const fixture = knowledgePrepareFixture();
    const preview = {
      name: 'Interview notes',
      text: fixture.document.text,
      source: 'BYOK',
      model: 'frozen-model',
      characters: fixture.document.text.length,
    };
    renderSettings(
      makeControl({
        state: {
          fileImport: { phase: 'preview', canReRecognizePages: true },
          preview,
          preparingPreview: true,
          jobs: [],
        },
      })
    );
    expect(
      screen.getByRole('button', { name: 'Confirm and index' })
    ).toBeDisabled();

    cleanup();
    renderSettings(
      makeControl({
        state: {
          fileImport: {
            phase: 'ocr',
            fileName: 'notes.pdf',
            canReRecognizePages: false,
          },
          preview,
          preparingPreview: false,
          jobs: [],
        },
      })
    );
    expect(
      screen.getByRole('button', { name: 'Confirm and index' })
    ).toBeDisabled();
  });

  it('每条待确认任务都在自己的卡片内预览正文，且查看不会开始入库', () => {
    const first = {
      ...makeJob('awaiting_confirmation', ['pending']),
      id: 'awaiting-job-1',
    };
    const second = {
      ...makeJob('awaiting_confirmation', ['pending', 'pending']),
      id: 'awaiting-job-2',
    };
    const knowledgeImport = makeControl({
      state: { fileImport: { phase: 'idle' }, jobs: [first, second] },
    });
    renderSettings(knowledgeImport);

    expect(
      screen.getByTestId(`knowledge-import-item-${first.id}`)
    ).not.toHaveClass('rounded-lg', 'border', 'bg-[var(--ui-surface)]');
    expect(
      screen.getByTestId(`knowledge-import-item-${second.id}`)
    ).not.toHaveClass('rounded-lg', 'border', 'bg-[var(--ui-surface)]');
    expect(within(screen.getByTestId(`knowledge-import-item-${first.id}`)).getByTestId('knowledge-inline-editor')).toBeInTheDocument();
    expect(within(screen.getByTestId(`knowledge-import-item-${second.id}`)).getByTestId('knowledge-inline-editor')).toBeInTheDocument();

    expect(knowledgeImport.openPreview).not.toHaveBeenCalled();
    expect(knowledgeImport.confirm).not.toHaveBeenCalled();
  });

  it('以已确认分块计数展示真实进度，并禁止未就绪知识库检索', () => {
    const job = makeJob('indexing', [
      'acknowledged',
      'writing',
      'pending',
    ]);
    const knowledgeImport = makeControl({
      state: { fileImport: { phase: 'idle' }, jobs: [job] },
    });
    renderSettings(knowledgeImport, [
      {
        id: job.knowledgeBaseId,
        name: 'Interview notes',
        sourceLabel: 'Imported file',
        searchEnabled: true,
        isDefault: false,
      },
    ]);

    expect(screen.getByText('1 / 3 chunks confirmed')).toBeInTheDocument();
    expect(
      screen.getByTestId(`knowledge-import-item-${job.id}`)
    ).not.toHaveClass('rounded-lg', 'border', 'bg-[var(--ui-surface)]');
    expect(
      within(screen.getByTestId(`knowledge-base-row-${job.knowledgeBaseId}`))
        .getByTestId('knowledge-base-search-checkbox')
    ).toBeDisabled();
  });

  it('待确认或失败的新库不会提前进入可用知识库列表', () => {
    const knowledgeBases = [
      {
        id: 'kb-pending',
        name: 'Pending base',
        sourceLabel: 'Imported file',
        searchEnabled: true,
        isDefault: false,
        indexingStatus: 'awaiting_confirmation',
      },
      {
        id: 'kb-failed',
        name: 'Failed base',
        sourceLabel: 'Imported file',
        searchEnabled: true,
        isDefault: false,
        indexingStatus: 'failed',
      },
    ] as SettingsKnowledgeBaseSectionProps['knowledgeBases'];
    renderSettings(makeControl(), knowledgeBases);

    for (const knowledgeBase of knowledgeBases) {
      expect(
        screen.queryByTestId(`knowledge-base-row-${knowledgeBase.id}`)
      ).not.toBeInTheDocument();
    }
  });

  it('失败任务只提供显式重试和移除动作', () => {
    const job = makeJob('failed', ['acknowledged', 'failed']);
    const knowledgeImport = makeControl({
      state: { fileImport: { phase: 'idle' }, jobs: [job] },
    });
    renderSettings(knowledgeImport);

    fireEvent.click(screen.getByRole('button', { name: 'Retry failed chunks' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove file' }));
    expect(knowledgeImport.retryJob).toHaveBeenCalledExactlyOnceWith(job.id);
    expect(knowledgeImport.removeFile).toHaveBeenCalledExactlyOnceWith(job.id);
  });
});
