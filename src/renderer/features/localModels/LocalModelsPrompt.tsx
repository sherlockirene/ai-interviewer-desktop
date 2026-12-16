/** 中文：首启按能力选择模型，所有下载仍交给共享部署客户端执行。 */
import { Mic, ScanText, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import type {
  LocalModelDescriptor,
  LocalModelId,
} from 'shared/localModels/types';
import { modelSizeLabel } from './LocalModelControls';

/** 中文：首启界面展示的本地能力分组，资源身份仍由目录描述提供。 */
type LocalCapability = 'ocr' | 'stt' | 'tts';

/** 中文：能力分组的翻译键与用途图标，不包含模型部署逻辑。 */
const CAPABILITY_PRESENTATION = [
  {
    id: 'ocr',
    nameKey: 'localModels.capabilities.ocr',
    descriptionKey: 'localModels.capabilities.ocrDescription',
    icon: ScanText,
  },
  {
    id: 'stt',
    nameKey: 'localModels.capabilities.stt',
    descriptionKey: 'localModels.capabilities.sttDescription',
    icon: Mic,
  },
  {
    id: 'tts',
    nameKey: 'localModels.capabilities.tts',
    descriptionKey: 'localModels.capabilities.ttsDescription',
    icon: Volume2,
  },
] as const satisfies readonly {
  /** 中文：本地模型目录中的稳定能力域。 */
  id: LocalCapability;
  /** 中文：当前语言资源中的用途名称键。 */
  nameKey: string;
  /** 中文：当前语言资源中的用途描述键。 */
  descriptionKey: string;
  /** 中文：用途的视觉提示图标。 */
  icon: typeof ScanText;
}[];

export interface LocalModelsPromptProps {
  /** 中文：尚未部署且可供用户选择的模型。 */
  models: readonly LocalModelDescriptor[];
  /** 中文：只有用户确认的模型才入下载队列。 */
  onConfirm: (ids: readonly LocalModelId[]) => void;
  /** 中文：关闭和跳过同样持久化首次提示记录。 */
  onSkip: () => void;
}

/** 中文：启动时优先展示 PP-OCR；目标平台不支持时退回可用 OCR 模型。 */
const getDefaultOcrModelId = (
  /** 中文：仅包含当前平台可部署且尚未就绪的本地模型。 */
  models: readonly LocalModelDescriptor[]
): LocalModelId | '' =>
  models.find(model => model.id === 'local-ppocr')?.id ??
  models.find(model => model.capability === 'ocr')?.id ??
  '';

export function LocalModelsPrompt({
  models,
  onConfirm,
  onSkip,
}: LocalModelsPromptProps) {
  const { t } = useTranslation('settings');
  const [selectedCapabilities, setSelectedCapabilities] = useState<
    LocalCapability[]
  >([]);
  const [selectedOcrModelId, setSelectedOcrModelId] = useState<
    LocalModelId | ''
  >(() => getDefaultOcrModelId(models));
  const ocrModels = models
    .filter(model => model.capability === 'ocr')
    .sort((left, right) => {
      if (left.id === 'local-ppocr') return -1;
      if (right.id === 'local-ppocr') return 1;
      return left.name.localeCompare(right.name);
    });
  const preferredOcrModelId = ocrModels.some(
    model => model.id === selectedOcrModelId
  )
    ? selectedOcrModelId
    : getDefaultOcrModelId(ocrModels);
  const selectedModels = models.filter(model => {
    if (model.capability === 'ocr')
      return (
        selectedCapabilities.includes('ocr') && model.id === preferredOcrModelId
      );
    return selectedCapabilities.includes(model.capability);
  });
  const totalSizeBytes = selectedModels.reduce(
    (total, model) => total + model.sizeBytes,
    0
  );

  const toggleCapability = (
    /** 中文：用户正在选择的本地能力域。 */
    capability: LocalCapability,
    /** 中文：复选框切换后的目标状态。 */
    checked: boolean
  ) => {
    setSelectedCapabilities(current =>
      checked
        ? current.includes(capability)
          ? current
          : [...current, capability]
        : current.filter(item => item !== capability)
    );
  };

  return (
    <Modal
      isOpen={true}
      title={t('localModels.title')}
      ariaLabel={t('localModels.title')}
      closeLabel={t('localModels.later')}
      onClose={onSkip}
      appearance="native-utility"
      mountScope="window"
      size="compact"
    >
      <div className="space-y-3.5 p-4">
        <p className="select-text text-sm leading-5 text-muted-foreground">
          {t('localModels.description')}
        </p>
        <div className="space-y-2.5">
          {CAPABILITY_PRESENTATION.filter(capability =>
            models.some(model => model.capability === capability.id)
          ).map(capability => {
            const Icon = capability.icon;
            const capabilityModels = models.filter(
              model => model.capability === capability.id
            );
            const isSelected = selectedCapabilities.includes(capability.id);
            const chosenModel =
              capability.id === 'ocr'
                ? ocrModels.find(model => model.id === preferredOcrModelId)
                : capabilityModels[0];
            const checkboxId = `local-model-capability-${capability.id}`;

            return (
              <fieldset
                key={capability.id}
                aria-labelledby={`${checkboxId}-label`}
                className={`min-w-0 rounded-lg border p-3 transition-colors ${
                  isSelected
                    ? 'border-[var(--ui-action)] bg-muted/30'
                    : 'border-[var(--ui-border)]'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <input
                    id={checkboxId}
                    aria-label={t(capability.nameKey)}
                    checked={isSelected}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--ui-action)]"
                    type="checkbox"
                    onChange={event =>
                      toggleCapability(capability.id, event.target.checked)
                    }
                  />
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted/50 text-muted-foreground">
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <label
                      id={`${checkboxId}-label`}
                      htmlFor={checkboxId}
                      className="block cursor-pointer select-text text-sm font-medium"
                    >
                      {t(capability.nameKey)}
                    </label>
                    <p className="mt-0.5 select-text text-xs leading-4 text-muted-foreground">
                      {t(capability.descriptionKey)}
                    </p>
                    {capability.id === 'ocr' && ocrModels.length > 1 ? (
                      <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{t('localModels.model')}</span>
                        <select
                          aria-label={t('localModels.ocrModel')}
                          className="min-w-0 rounded-md border border-[var(--ui-border)] bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus-visible:border-[var(--ui-action)]"
                          value={preferredOcrModelId}
                          onChange={event =>
                            setSelectedOcrModelId(
                              event.currentTarget.value as LocalModelId
                            )
                          }
                        >
                          {ocrModels.map(model => (
                            <option key={model.id} value={model.id}>
                              {model.name} · {modelSizeLabel(model.sizeBytes)}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : chosenModel ? (
                      <p className="mt-2 select-text text-xs text-muted-foreground">
                        {chosenModel.name} ·{' '}
                        {modelSizeLabel(chosenModel.sizeBytes)}
                      </p>
                    ) : null}
                  </div>
                </div>
              </fieldset>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="select-text text-xs text-muted-foreground">
            {t('localModels.selectionSummary', {
              count: selectedModels.length,
              size: modelSizeLabel(totalSizeBytes),
            })}
          </span>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded-md border border-[var(--ui-border)] px-3 py-2 text-xs text-muted-foreground transition hover:bg-muted/50"
              onClick={onSkip}
            >
              {t('localModels.later')}
            </button>
            <button
              type="button"
              className="rounded-md border border-transparent bg-[var(--ui-action)] px-3 py-2 text-xs font-medium text-[var(--ui-action-foreground)] transition hover:bg-[var(--ui-action-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={selectedModels.length === 0}
              onClick={() => onConfirm(selectedModels.map(model => model.id))}
            >
              {t('localModels.confirm')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
