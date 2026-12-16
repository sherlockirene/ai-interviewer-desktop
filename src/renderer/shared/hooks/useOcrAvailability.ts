// OCR 状态复用执行路由与本地模型资源的实时快照。
import { useSyncExternalStore } from 'react';
import { getLocalModelsRuntime } from 'renderer/application/runtime/bootstrap/localModelsRuntime';
import { getSelectedOcrCapabilityRoute } from 'renderer/application/runtime/factories/ocrCapabilityRoute';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

/** OCR 输入、状态栏与通知共享实际执行路由及资源快照。 */
export function useOcrAvailability() {
  const runtime = getLocalModelsRuntime();
  const models = useSyncExternalStore(runtime.subscribe, runtime.getState, runtime.getState);
  useSettingsStore(state => state.capabilitySelectionByDomain.ocr);
  useSettingsStore(state => state.capabilityBindingsById);
  useSettingsStore(state => state.availableProvidersByDomain.ocr);
  useSettingsStore(state => state.providerConfigs);
  if (getSelectedOcrCapabilityRoute()) return 'available' as const;
  return models.models.length === 0 ? 'checking' as const : 'unavailable' as const;
}
