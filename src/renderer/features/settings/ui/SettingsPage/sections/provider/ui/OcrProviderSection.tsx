/** 中文：OCR 适配现有设置与部署快照，公共卡片不调用识别服务。 */
import { useTranslation } from 'react-i18next';
import type { OcrSettingsCard } from 'renderer/features/settings/model/ocrSettingsModel';
import type { LocalModelAction } from 'shared/localModels/types';
import { CapabilityCard } from './cards/capability/CapabilityCard';
import { useCapabilityCardCopy } from './cards/capability/useCapabilityCardCopy';
import { buildLocalResourceModules } from './cards/localDeploymentView';

export interface OcrProviderSectionProps {
  /** 中文：容器已投影的真实卡片。 */ cards: readonly OcrSettingsCard[];
  /** 中文：明确选择时由原入口重新校验就绪状态。 */ onSelect: (
    key: string
  ) => void;
  /** 中文：共享模型管理器动作。 */ onModelAction: (
    id: string,
    action: LocalModelAction
  ) => void;
  /** 中文：兼容原容器输入，视觉已统一由公共骨架提供。 */ availableCardBase?: string;
  /** 中文：兼容原容器输入。 */ availableCardSelected?: string;
}
export function OcrProviderSection(props: OcrProviderSectionProps) {
  const { t } = useTranslation('settings');
  const copy = useCapabilityCardCopy();
  return (
    <>
      {props.cards.map(card => {
        const modules = card.snapshot
          ? buildLocalResourceModules(card.snapshot, t)
          : undefined;
        return (
          <CapabilityCard
            key={card.key}
            copy={copy}
            view={{
              id: card.key,
              domain: 'ocr',
              title: card.name,
              attributes: { 'data-ocr-provider-id': card.providerId },
              selection: {
                selected: card.selected,
                visible: card.selected || card.canSelect,
                disabled: !card.canSelect,
              },
              sourceOptions: [
                {
                  value: 'local',
                  label: t('page.providerSettings.available.local'),
                },
              ],
              fields: [],
              menuActions: modules?.menuActions,
              access: {
                kind: 'local',
                deployment: modules?.deployment,
              },
            }}
            onIntent={intent => {
              if (intent.type === 'select') props.onSelect(card.key);
              if (intent.type === 'action' && card.snapshot) {
                const action = intent.actionId.slice('resource:'.length);
                if (
                  action === 'download' ||
                  action === 'pause' ||
                  action === 'cancel' ||
                  action === 'delete'
                )
                  props.onModelAction(card.snapshot.model.id, action);
              }
            }}
          />
        );
      })}
    </>
  );
}
