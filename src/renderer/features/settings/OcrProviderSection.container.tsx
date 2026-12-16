/** 中文：OCR 设置容器复用唯一设置/资源 Store，选择时重新校验最新快照。 */
import { getLocalModelsRuntime } from 'renderer/application/runtime/bootstrap/localModelsRuntime';
import { getRuntimeCapabilityAvailabilitySnapshot } from 'renderer/application/runtime/factories/capabilityAvailability';
import { useLocalModels } from 'renderer/features/localModels/useLocalModels';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { buildOcrSettingsState } from './model/ocrSettingsModel';
import { OcrProviderSection } from './ui/SettingsPage/sections/provider/ui/OcrProviderSection';
/** 中文：外层只传公共展示样式，状态和选择不经过大体积设置 orchestrator。 */
export interface OcrProviderSectionContainerProps {
  /** 中文：公共卡片样式。 */ availableCardBase?: string;
  /** 中文：公共选中样式。 */ availableCardSelected?: string;
}
export function OcrProviderSectionContainer(
  props: OcrProviderSectionContainerProps
) {
  const settings = useSettingsStore();
  const { state, action } = useLocalModels();
  const build = (latest = settings, localModels = state) =>
    buildOcrSettingsState({
      settings: latest,
      localModels,
      runtimeAvailableProviders:
        getRuntimeCapabilityAvailabilitySnapshot()?.providersByDomain.ocr ?? [],
    });
  const { cards } = build();
  const onSelect = (key: string) => {
    const latest = useSettingsStore.getState();
    const binding = build(latest, getLocalModelsRuntime().getState()).bindings[
      key
    ];
    if (binding) latest.setCapabilityRoute(binding, 'user');
  };
  return (
    <OcrProviderSection
      {...props}
      cards={cards}
      onSelect={onSelect}
      onModelAction={action}
    />
  );
}
