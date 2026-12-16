// Settings knowledge-base action handlers for settings screen workflows.
import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';
import { INTERVIEW_KNOWLEDGE_BASE_ID } from 'lib/memory/knowledgeBase';
import type { KnowledgeDocumentImportRuntime } from 'renderer/application/domain/documents/knowledgeImportViewTypes';

type UseKnowledgeBaseHandlersInput = {
  addKnowledgeBase: (base: KnowledgeBaseConfig) => void;
  updateKnowledgeBase: (
    id: string,
    patch: Partial<Pick<KnowledgeBaseConfig, 'name' | 'searchEnabled'>>
  ) => void;
  removeKnowledgeBase: (id: string) => void;
  setKnowledgeBaseSearchEnabled: (id: string, enabled: boolean) => void;
  /** 中文：只把文件交给共享 Application 任务，不在设置层解析或写向量。 */
  knowledgeDocumentImport: Pick<
    KnowledgeDocumentImportRuntime,
    'beginBatch' | 'removeKnowledgeBase'
  >;
};

export const createKnowledgeBaseHandlers = (
  input: UseKnowledgeBaseHandlersInput
) => {
  const handleToggleKnowledgeBaseSearch = (id: string, enabled: boolean) => {
    input.setKnowledgeBaseSearchEnabled(id, enabled);
  };

  const handleRemoveKnowledgeBase = (id: string) => {
    if (id === INTERVIEW_KNOWLEDGE_BASE_ID) {
      return;
    }
    void input.knowledgeDocumentImport.removeKnowledgeBase(id);
  };

  const handleUpdateKnowledgeBaseName = (id: string, name: string) => {
    input.updateKnowledgeBase(id, { name });
  };

  const handleImportKnowledgeBaseFiles = (payload: {
    /** 中文：创建一个新库时使用的名称；追加已有库时为空。 */
    name: string;
    /** 中文：当前批次中的所有原始文件。 */
    files: File[];
    /** 中文：指定批次共同追加到的可选知识库身份。 */
    targetKnowledgeBaseId?: string;
  }) => {
    const trimmed = payload.name.trim();
    if (!payload.files.length || (!trimmed && !payload.targetKnowledgeBaseId)) {
      return;
    }
    void input.knowledgeDocumentImport.beginBatch({
      name: trimmed,
      files: payload.files,
      ...(payload.targetKnowledgeBaseId
        ? { targetKnowledgeBaseId: payload.targetKnowledgeBaseId }
        : {}),
    });
  };

  return {
    handleToggleKnowledgeBaseSearch,
    handleRemoveKnowledgeBase,
    handleUpdateKnowledgeBaseName,
    handleImportKnowledgeBaseFiles,
  };
};
