// 中文：文档有限原因统一进入已有通知中心，保留动态翻译和恢复入口。
import { translateI18nText } from 'i18n/proxyText';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION } from 'renderer/application/domain/notification/mappings/shared/ocrNotifications';

/** 中文：有限错误与翻译键同名，未知底层错误统一脱敏。 */
const knownReasons = new Set([
  'document_format_unsupported',
  'document_format_mismatch',
  'document_file_too_large',
  'document_page_limit_exceeded',
  'document_encoding_required',
  'document_corrupted',
  'document_encrypted',
  'document_timeout',
  'document_empty',
  'document_partial',
  'document_read_failed',
  'document_file_count_exceeded',
  'document_index_failed',
  'document_source_migration_failed',
  'document_delete_failed',
  'document_edit_failed',
  'document_embedding_incompatible',
]);
/** 中文：分发文档通知，不记录文件正文或解码器原始错误。 */
export const notifyDocumentImportFailure = (
  /** 中文：应用已有通知中心。 */ center: Pick<NotificationCenter, 'notify'>,
  /** 中文：文档服务报告的有限原因。 */ reason: string
): void => {
  if (reason === 'document_cancelled') return;
  if (reason === 'document_ocr_not_configured') {
    center.notify(OCR_PROVIDER_NOT_CONFIGURED_NOTIFICATION);
    return;
  }
  if (reason === 'document_embedding_not_configured') {
    center.notify({
      level: 'warning',
      code: 'provider_not_configured',
      reason,
      message: translateI18nText(
        'notification',
        'documents.document_embedding_not_configured',
        '请先在设置中选择可用的 Embedding 服务，再确认知识入库。'
      ),
      messageTranslation: {
        key: 'documents.document_embedding_not_configured',
      },
      action: {
        id: 'open_settings',
        label: translateI18nText(
          'notification',
          'actions.openSettings',
          '打开设置'
        ),
        labelTranslation: { key: 'actions.openSettings' },
        settingsTarget: { section: 'provider', domain: 'embedding' },
      },
      dedupeKey: 'documents:embedding_not_configured',
      ttlMs: null,
    });
    return;
  }
  const safeReason = knownReasons.has(reason) ? reason : 'document_corrupted';
  const key = `documents.${safeReason}`;
  center.notify({
    level: 'warning',
    code: safeReason === 'document_timeout' ? 'timeout' : 'retryable',
    reason: safeReason,
    message: translateI18nText(
      'notification',
      key,
      '文档导入未完成，请检查文件后重试。'
    ),
    messageTranslation: { key },
    dedupeKey: `documents:${safeReason}`,
    ttlMs: 6000,
  });
};
