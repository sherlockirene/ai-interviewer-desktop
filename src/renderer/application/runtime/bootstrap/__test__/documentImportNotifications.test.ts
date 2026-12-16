// 中文：文件错误使用已有消息中心与安全翻译，配置缺失提供明确设置入口。
import { describe, expect, it, vi } from 'vitest';
import { notifyDocumentImportFailure } from '../documentImportNotifications';
describe('文档导入通知', () => {
  it.each(['document_source_migration_failed', 'document_delete_failed', 'document_edit_failed'])('对 %s 保留具体错误，避免误导用户重试分块', reason => {
    const center = { notify: vi.fn() };
    notifyDocumentImportFailure(center as never, reason);
    expect(center.notify).toHaveBeenCalledWith(expect.objectContaining({ reason, messageTranslation: { key: `documents.${reason}` } }));
  });
  it('Embedding未配置引导对应能力设置，不给通用损坏文件提示', () => {
    const center = { notify: vi.fn() };
    notifyDocumentImportFailure(center as never, 'document_embedding_not_configured');
    expect(center.notify).toHaveBeenCalledWith(expect.objectContaining({ reason: 'document_embedding_not_configured', action: expect.objectContaining({ id: 'open_settings', settingsTarget: { section: 'provider', domain: 'embedding' } }) }));
  });
  it('未知底层错误脱敏，取消不增加通知', () => {
    const center = { notify: vi.fn() };
    notifyDocumentImportFailure(center as never, 'private error content');
    notifyDocumentImportFailure(center as never, 'document_cancelled');
    expect(center.notify).toHaveBeenCalledOnce();
    expect(center.notify).toHaveBeenCalledWith(expect.objectContaining({ reason: 'document_corrupted', messageTranslation: { key: 'documents.document_corrupted' } }));
  });
});
