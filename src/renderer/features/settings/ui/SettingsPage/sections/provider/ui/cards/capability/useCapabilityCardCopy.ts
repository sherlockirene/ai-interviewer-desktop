/** 中文：正式卡片公共文案；能力或来源专属文字由适配层提供。 */
import { useTranslation } from 'react-i18next';
import type { CapabilityCardCopy } from './capabilityCardTypes';

export function useCapabilityCardCopy(): CapabilityCardCopy {
  const { t } = useTranslation('settings');
  return {
    select: t('capabilityCards.select'),
    selected: t('capabilityCards.selected'),
    source: t('capabilityCards.source'),
    more: t('capabilityCards.more'),
    modelPlaceholder: t('capabilityCards.modelPlaceholder'),
    searchPlaceholder: t('capabilityCards.searchPlaceholder'),
    noResults: t('capabilityCards.noResults'),
    details: t('capabilityCards.details'),
    actionFailed: t('capabilityCards.actionFailed'),
    pending: t('capabilityCards.pending'),
  };
}
