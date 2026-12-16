import type { AiProviderId } from 'shared/ai/types';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';

type ResolveExplicitActivationSelectionInput = {
  /** 中文：用户在设置页明确点击选择的 AI Provider。 */
  providerId: AiProviderId;
  /** 中文：该 Provider 的 AI 能力域正式模型目录。 */
  availableModels?: string[];
  /** 中文：保留在目录中的已选 AI 模型。 */
  currentAiModel?: string;
};

const resolveAiModels = (input: ResolveExplicitActivationSelectionInput) => {
  return (input.availableModels ?? [])
    .map(model => model.trim())
    .filter(Boolean);
};

const resolvePreferredModel = (
  models: string[],
  currentModel: string | undefined,
  hasCatalog: boolean,
  defaultModel: string | undefined
) => {
  const normalizedCurrentModel = currentModel?.trim() ?? '';
  if (normalizedCurrentModel && models.includes(normalizedCurrentModel)) {
    return normalizedCurrentModel;
  }
  if (!hasCatalog && normalizedCurrentModel) {
    return normalizedCurrentModel;
  }
  if (!hasCatalog && defaultModel?.trim()) {
    return defaultModel.trim();
  }
  return models[0] ?? '';
};

export const resolveExplicitActivationSelection = (
  input: ResolveExplicitActivationSelectionInput
) => {
  const manifest = resolveBuiltinAiProviderManifest(input.providerId);
  return {
    aiModel: resolvePreferredModel(
      resolveAiModels(input),
      input.currentAiModel,
      input.availableModels !== undefined,
      manifest?.runtimeDefaults.model
    ),
  };
};
