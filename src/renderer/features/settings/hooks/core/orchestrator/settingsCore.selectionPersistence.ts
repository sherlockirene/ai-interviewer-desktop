import type {
  EmbeddingProviderId,
  ProviderSource,
} from 'renderer/store/settings/useSettingsStore';
// Authenticated per-user provider selection persistence bindings for settings core.
import type { AiProviderId } from 'shared/ai/types';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import {
  isCapabilityBindingUsable,
  isCapabilitySelectionUsable,
} from 'shared/capabilities/capabilitySelection';
import type { SttProviderId } from 'shared/stt/types';
import { persistAuthenticatedDomainSelection } from '../../validation/provider/authenticatedSelectionPersistence';

type SessionSnapshot = {
  status: string;
  userId: string | null;
};

type DomainSelectionSnapshot = {
  /** 中文：正式能力绑定，包含每个 Service 的来源、模型和凭据引用。 */
  capabilityBindingsById: Record<string, CapabilityBinding>;
  /** 中文：按能力域保存的完整选择，作为账户记忆的唯一输入。 */
  capabilitySelectionByDomain: Partial<
    Record<'ai' | 'embedding' | 'stt', CapabilitySelection>
  >;
};

type CreateAuthenticatedSelectionBindingsInput = {
  getSessionSnapshot: () => Promise<SessionSnapshot | undefined>;
  getSettings: () => DomainSelectionSnapshot;
  setDomainLastAuthenticatedSelectionForUser: (
    userId: string,
    domain: 'ai' | 'embedding' | 'stt',
    selection: {
      provider: string;
      source: ProviderSource;
      model: string | null;
    }
  ) => void;
};

  const persistSelection = async (
  input: CreateAuthenticatedSelectionBindingsInput,
  domain: 'ai' | 'embedding' | 'stt',
  providerId: string,
  source: ProviderSource,
  model: string | null
): Promise<void> => {
  await persistAuthenticatedDomainSelection({
    providerId,
    source,
    model,
    getSessionSnapshot: input.getSessionSnapshot,
    setAuthenticatedSelection: (userId, selection) => {
      input.setDomainLastAuthenticatedSelectionForUser(
        userId,
        domain,
        selection
      );
    },
  });
};

export const createAuthenticatedSelectionBindings = (
  input: CreateAuthenticatedSelectionBindingsInput
) => ({
  persistAiSelection: async (providerId: AiProviderId): Promise<void> => {
    const settings = input.getSettings();
    const selection = settings.capabilitySelectionByDomain.ai;
    const binding = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    if (
      !binding ||
      binding.domain !== 'ai' ||
      binding.providerId !== providerId ||
      !isCapabilityBindingUsable(binding) ||
      !isCapabilitySelectionUsable(selection, [binding]) ||
      (binding.source !== 'byok' && binding.source !== 'server')
    ) {
      return;
    }
    // 中文：账户记忆只从正式 AI Binding/Selection 生成，避免旧 Provider
    // 镜像变化覆盖已经冻结的模型或来源。
    await persistSelection(
      input,
      'ai',
      binding.providerId,
      binding.source,
      selection?.modelId ?? binding.modelId ?? null
    );
  },
  persistEmbeddingSelection: async (
    providerId: EmbeddingProviderId
  ): Promise<void> => {
    const settings = input.getSettings();
    const selection = settings.capabilitySelectionByDomain.embedding;
    const binding = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    if (
      !binding ||
      binding.domain !== 'embedding' ||
      binding.providerId !== providerId ||
      !isCapabilityBindingUsable(binding) ||
      !isCapabilitySelectionUsable(selection, [binding]) ||
      (binding.source !== 'byok' && binding.source !== 'server')
    ) {
      return;
    }
    // 中文：账户记忆从正式 Binding/Selection 生成，不再从旧 Provider/source/model
    // 投影重新拼接 Embedding 路由。
    const model = selection?.modelId ?? binding.modelId ?? null;
    await persistSelection(input, 'embedding', binding.providerId, binding.source, model);
  },
  persistSttSelection: async (): Promise<void> => {
    const settings = input.getSettings();
    const selection = settings.capabilitySelectionByDomain.stt;
    const binding = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    if (!binding || binding.domain !== 'stt') {
      return;
    }
    // 中文：local 是机器级能力，不写入账户记忆，也不进入远程凭据持久化。
    if (binding.source === 'local') {
      return;
    }
    await persistSelection(
      input,
      'stt',
      binding.providerId as SttProviderId,
      binding.source,
      null
    );
  },
});
