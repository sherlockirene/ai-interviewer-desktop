import type { Logger } from 'lib/logger/Logger';
import { createByokCredentialManager } from './byokCredentialManager';
import { createByokOperationWrapper } from './byokOperationWrapper';
import { createByokProfileManager } from './byokProfileManager';
// Main entry service for BYOK secure secrets operations.
import type { ByokSecretsStateV3 } from './byokSecretsTypes';

type CreateMainByokSecretsServiceInput = {
  /** 中文：传递给凭据操作包装器的脱敏日志接口。 */
  logger?: Logger;
  /** 中文：允许测试注入确定时间戳的时钟函数。 */
  now?: () => number;
};

export const createMainByokSecretsService = (
  input: CreateMainByokSecretsServiceInput = {}
) => {
  // Create the operation wrapper first
  const wrapper = createByokOperationWrapper(input);

  // Create managers using the wrapper (wrapper comes first, then input)
  const profileManager = createByokProfileManager(wrapper);
  const credentialManager = createByokCredentialManager(wrapper, input);

  return {
    // State operations
    loadState: async () =>
      wrapper.withOp({ op: 'loadState' }, async () => {
        const { loadMainByokSecretsState } = await import(
          './mainByokSecretsPersistence'
        );
        return loadMainByokSecretsState();
      }),
    saveState: async (
      /** 中文：需要完整加密持久化的凭据库状态。 */
      state: ByokSecretsStateV3
    ) =>
      wrapper.withOp({ op: 'saveState' }, () =>
        wrapper.withMutation(async () => {
          const { saveMainByokSecretsState } = await import(
            './mainByokSecretsPersistence'
          );
          return saveMainByokSecretsState(state);
        })
      ),

    // Profile operations
    listProfiles: profileManager.listProfiles,
    addProfile: profileManager.addProfile,
    renameProfile: profileManager.renameProfile,
    removeProfile: profileManager.removeProfile,

    // Credential operations
    listCredentialSummaries: credentialManager.listCredentialSummaries,
    listProfileProviderSnapshots:
      credentialManager.listProfileProviderSnapshots,
    createCredentialPayload: credentialManager.createCredentialPayload,
    updateCredentialPayload: credentialManager.updateCredentialPayload,
    removeCredential: credentialManager.removeCredential,
    revealCredentialField: credentialManager.revealCredentialField,
    getLastUsedCredentialId: credentialManager.getLastUsedCredentialId,
    setLastUsedCredentialId: credentialManager.setLastUsedCredentialId,
    resolveAiRuntimeCredential: credentialManager.resolveAiRuntimeCredential,
    resolveProviderRuntimeCredential:
      credentialManager.resolveProviderRuntimeCredential,
    readDefaultCredentialValue: credentialManager.readDefaultCredentialValue,
  };
};

export type MainByokSecretsService = ReturnType<
  typeof createMainByokSecretsService
>;
