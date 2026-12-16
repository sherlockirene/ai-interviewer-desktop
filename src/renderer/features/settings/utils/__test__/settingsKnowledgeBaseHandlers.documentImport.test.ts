// 中文：批量导入入口只交给 Application 文档任务，禁止直接写向量。
import { describe, expect, it, vi } from 'vitest';
import { INTERVIEW_KNOWLEDGE_BASE_ID } from 'lib/memory/knowledgeBase';
import { createKnowledgeBaseHandlers } from '../settingsKnowledgeBaseHandlers';

const { importFile } = vi.hoisted(() => ({ importFile: vi.fn(async () => undefined) }));
vi.mock('renderer/application/runtime/bootstrap/memoryWriteRuntime', () => ({ getMemoryWriteService: () => ({ importFile }) }));

const setup = () => {
  const input = {
    addKnowledgeBase: vi.fn(), updateKnowledgeBase: vi.fn(),
    removeKnowledgeBase: vi.fn(), setKnowledgeBaseSearchEnabled: vi.fn(),
    knowledgeDocumentImport: {
      beginBatch: vi.fn(async (_payload: { name: string; files: File[] }) => undefined),
      removeKnowledgeBase: vi.fn(async (_id: string) => undefined),
    },
  };
  return { input, handlers: createKnowledgeBaseHandlers(input) };
};

describe('设置知识文件共享任务入口', () => {
  it('选择文件只beginBatch并保留全部原始File，不直接创建已可搜索知识库', () => {
    importFile.mockClear();
    const { input, handlers } = setup();
    const file = { name: 'notes.pdf', text: vi.fn() } as unknown as File;
    handlers.handleImportKnowledgeBaseFiles({ name: ' 知识资料 ', files: [file] });
    expect(input.knowledgeDocumentImport.beginBatch).toHaveBeenCalledExactlyOnceWith({ name: '知识资料', files: [file] });
    expect(input.addKnowledgeBase).not.toHaveBeenCalled();
    expect(importFile).not.toHaveBeenCalled();
    expect(file.text).not.toHaveBeenCalled();
  });

  it('空新库名称保持校验，不开始解析', () => {
    const { input, handlers } = setup();
    handlers.handleImportKnowledgeBaseFiles({ name: '  ', files: [{} as File] });
    expect(input.knowledgeDocumentImport.beginBatch).not.toHaveBeenCalled();
  });

  it('删除文件知识库走运行时，默认面试库仍受保护', () => {
    const { input, handlers } = setup();
    handlers.handleRemoveKnowledgeBase('kb-1');
    expect(input.knowledgeDocumentImport.removeKnowledgeBase).toHaveBeenCalledExactlyOnceWith('kb-1');
    expect(input.removeKnowledgeBase).not.toHaveBeenCalled();
    handlers.handleRemoveKnowledgeBase(INTERVIEW_KNOWLEDGE_BASE_ID);
    expect(input.knowledgeDocumentImport.removeKnowledgeBase).toHaveBeenCalledTimes(1);
  });
});
