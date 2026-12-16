// BYOK provider state helpers for settings orchestrator.
import type { AiProviderId } from 'shared/ai/types';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';

type ByokSecretsApi = {
  listCredentialSummaries: (
    /** 中文：要列出安全凭据摘要的 Provider。 */
    providerId: AiProviderId,
    /** 中文：仅列出指定安全配置档中的凭据。 */
    profileId: string
  ) => Promise<ByokSecretCredentialSummary[]>;
  removeCredential: (
    /** 中文：待删除凭据所属 Provider。 */
    providerId: AiProviderId,
    /** 中文：要删除的唯一凭据 ID。 */
    credentialId: string,
    /** 中文：只在该配置档内执行删除。 */
    profileId: string
  ) => Promise<void>;
};

type MergeAvailableAiProvidersInput = {
  currentAvailableProviders: AiProviderId[];
  serverManagedProviders: AiProviderId[];
  byokProviders: AiProviderId[];
  resetToSnapshot?: boolean;
};

/**
 * 合并 server 与 BYOK provider，保留当前列表避免验证中的瞬时闪烁。
 */
export const mergeAvailableAiProviders = (
  input: MergeAvailableAiProvidersInput
): AiProviderId[] => {
  if (input.resetToSnapshot) {
    const next = new Set<AiProviderId>();
    for (const providerId of input.serverManagedProviders) {
      next.add(providerId);
    }
    for (const providerId of input.byokProviders) {
      next.add(providerId);
    }
    return Array.from(next);
  }
  const next = new Set<AiProviderId>(input.currentAvailableProviders);
  for (const providerId of input.serverManagedProviders) {
    next.add(providerId);
  }
  for (const providerId of input.byokProviders) {
    next.add(providerId);
  }
  return Array.from(next);
};

type DeleteAllByokCredentialsForProviderInput = {
  /** 中文：需要清理凭据的 Provider。 */
  providerId: AiProviderId;
  /** 中文：限定本次清理作用范围的安全配置档。 */
  profileId: string;
  /** 中文：安全凭据仓库接口；缺失时必须显式报错。 */
  byokSecretsApi?: ByokSecretsApi;
  /** 中文：每条凭据持久删除成功后清理引用它的正式能力路由。 */
  onCredentialDeleted?: (credentialId: string) => void;
};

/**
 * 删除指定 Provider 在当前配置档下的全部 BYOK 凭据。
 */
export const deleteAllByokCredentialsForProvider = async (
  /** 中文：本次删除范围和安全仓库操作入口。 */
  input: DeleteAllByokCredentialsForProviderInput
): Promise<void> => {
  if (!input.byokSecretsApi) {
    throw new Error('byok_secrets_unavailable');
  }
  const summaries = await input.byokSecretsApi.listCredentialSummaries(
    input.providerId,
    input.profileId
  );
  for (const summary of summaries) {
    await input.byokSecretsApi.removeCredential(
      input.providerId,
      summary.credentialId,
      input.profileId
    );
    input.onCredentialDeleted?.(summary.credentialId);
  }
};

/** 中文：卡片删除操作依赖的能力可用性、摘要、确认和刷新入口。 */
type AvailableProviderRemovalInput = {
  /** 中文：该 Provider 当前是否分别拥有 BYOK 和 Server 能力。 */
  sourceCapabilities: Partial<
    Record<AiProviderId, { byok: boolean; server: boolean }>
  >;
  /** 中文：活动凭据档案内各 Provider 的非敏感凭据摘要。 */
  keySummaries: Partial<Record<AiProviderId, readonly unknown[]>>;
  /** 中文：本次移除限定的安全凭据档案。 */
  profileId: string;
  /** 中文：安全凭据删除接口；可缺省并由删除操作显式失败。 */
  byokSecretsApi?: ByokSecretsApi;
  /** 中文：用户取消确认时返回 false；未提供时沿用无需确认的环境行为。 */
  confirmRemoval?: () => boolean;
  /** 中文：凭据删除成功后移除其所有正式 Binding 引用。 */
  onCredentialDeleted: (
    providerId: AiProviderId,
    profileId: string,
    credentialId: string
  ) => void;
  /** 中文：凭据清空后让设置层更新 Provider 的 BYOK 可用状态。 */
  onAvailableProviderRemove: (providerId: AiProviderId) => void;
  /** 中文：删除结束或部分失败时重新读取安全凭据摘要。 */
  onByokKeysRefresh: () => void;
};

/**
 * 中文：创建设置卡片的 BYOK 移除操作；保留 Server-only Provider，
 * 并在部分删除失败时刷新事实状态后继续向调用者报告错误。
 */
export const createAvailableProviderRemovalHandler =
  (
    /** 中文：冻结本次删除操作要使用的凭据摘要和安全仓库端口。 */
    input: AvailableProviderRemovalInput
  ): ((providerId: AiProviderId) => Promise<void>) =>
  async (providerId: AiProviderId): Promise<void> => {
    const sourceCapabilities = input.sourceCapabilities[providerId] ?? {
      byok: false,
      server: false,
    };
    const keySummaries = input.keySummaries[providerId] ?? [];
    if (keySummaries.length === 0) {
      if (!sourceCapabilities.server) {
        input.onAvailableProviderRemove(providerId);
      }
      return;
    }
    if (input.confirmRemoval && !input.confirmRemoval()) {
      return;
    }
    try {
      await deleteAllByokCredentialsForProvider({
        providerId,
        profileId: input.profileId,
        byokSecretsApi: input.byokSecretsApi,
        onCredentialDeleted: credentialId =>
          input.onCredentialDeleted(providerId, input.profileId, credentialId),
      });
    } catch (error) {
      input.onByokKeysRefresh();
      throw error;
    }
    input.onAvailableProviderRemove(providerId);
    input.onByokKeysRefresh();
  };
